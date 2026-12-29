"""
Nautical Math Tool - Route Analysis and Battery Validation

Educational Concepts:
- **Haversine Formula**: Calculates great-circle distance on Earth's curved surface
- **Great Circle**: Shortest path between two points on a sphere
- **Bearing**: Compass direction from one point to another (0-360°, 0=North)
- **Battery Reserve Rule**: Safety margin ensuring assets can return safely

This tool uses pure Python mathematics (no heavy GIS libraries like Shapely or GeoPandas).
"""

import logging
import math
from typing import List, Dict, Optional
from pydantic import BaseModel, Field, field_validator

logger = logging.getLogger(__name__)

# Earth's radius in nautical miles (average)
EARTH_RADIUS_NM = 3440.065

# Asset-specific battery consumption rates (% per nautical mile)
BATTERY_CONSUMPTION_RATES = {
    "uav": 2.0,       # UAV drone: 2% per NM
    "auv": 1.5,       # AUV: 1.5% per NM
    "drone": 2.0,     # Alias for UAV
    "torpedo": 0.0,   # Torpedoes don't use battery percentage model
}

# Minimum battery reserve required (safety rule)
MINIMUM_RESERVE_PCT = 25.0


class Waypoint(BaseModel):
    """Geographic coordinate (WGS84)."""
    latitude: float = Field(..., description="Latitude in degrees (-90 to 90)")
    longitude: float = Field(..., description="Longitude in degrees (-180 to 180)")
    
    @field_validator('latitude')
    @classmethod
    def validate_latitude(cls, v):
        if not -90 <= v <= 90:
            raise ValueError(f"Latitude {v} out of valid range (-90 to 90)")
        return v
    
    @field_validator('longitude')
    @classmethod
    def validate_longitude(cls, v):
        if not -180 <= v <= 180:
            raise ValueError(f"Longitude {v} out of valid range (-180 to 180)")
        return v


class RouteAnalysis(BaseModel):
    """
    Complete route analysis with distance, bearing, and battery calculations.
    
    Educational Note:
    This shows whether a mission route is safe given the asset's battery capacity.
    The 25% reserve rule ensures the asset can handle unexpected conditions and
    still return safely.
    """
    waypoints: List[Dict] = Field(..., description="List of waypoints (lat, lon)")
    asset_type: str = Field(..., description="Asset type (uav, auv, drone)")
    total_distance_nm: float = Field(..., description="Total route distance in nautical miles")
    leg_distances_nm: List[float] = Field(..., description="Distance of each route leg")
    leg_bearings_deg: List[float] = Field(..., description="Initial bearing for each leg (0-360°)")
    estimated_duration_hours: Optional[float] = Field(None, description="Estimated mission duration")
    projected_battery_consumption_pct: float = Field(..., description="Total battery consumption %")
    battery_reserve_pct: float = Field(..., description="Remaining battery reserve %")
    reserve_rule_violated: bool = Field(..., description="True if reserve drops below 25%")
    analysis_warnings: List[str] = Field(default_factory=list, description="Safety warnings")


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate great-circle distance between two points using Haversine formula.
    
    Args:
        lat1, lon1: First point coordinates (degrees)
        lat2, lon2: Second point coordinates (degrees)
    
    Returns:
        Distance in nautical miles
    
    Educational Note:
    The Haversine formula accounts for Earth's spherical shape.
    It's accurate for most distances (error <0.5% for distances up to 1000 NM).
    
    For extreme precision over very long distances (>5000 NM), use Vincenty formula,
    but Haversine is perfect for naval operations.
    
    Formula:
    a = sin²(Δφ/2) + cos(φ1) × cos(φ2) × sin²(Δλ/2)
    c = 2 × atan2(√a, √(1−a))
    d = R × c
    
    where φ = latitude, λ = longitude, R = Earth's radius
    """
    # Convert degrees to radians
    lat1_rad = math.radians(lat1)
    lon1_rad = math.radians(lon1)
    lat2_rad = math.radians(lat2)
    lon2_rad = math.radians(lon2)
    
    # Differences
    dlat = lat2_rad - lat1_rad
    dlon = lon2_rad - lon1_rad
    
    # Haversine formula
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    distance = EARTH_RADIUS_NM * c
    
    return distance


def calculate_bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate initial compass bearing from point 1 to point 2.
    
    Args:
        lat1, lon1: Starting point coordinates (degrees)
        lat2, lon2: Ending point coordinates (degrees)
    
    Returns:
        Initial bearing in degrees (0-360°, where 0=North, 90=East, 180=South, 270=West)
    
    Educational Note:
    This is the **initial bearing** (also called forward azimuth).
    On a curved Earth, the bearing changes continuously along a great-circle path.
    
    For example, flying from New York to London:
    - Initial bearing: ~51° (northeast)
    - Final bearing: ~109° (east-southeast)
    
    For short distances (<500 NM), bearing change is negligible.
    
    Formula:
    θ = atan2(sin(Δλ) × cos(φ2), cos(φ1) × sin(φ2) − sin(φ1) × cos(φ2) × cos(Δλ))
    bearing = (θ × 180/π + 360) mod 360
    """
    # Convert to radians
    lat1_rad = math.radians(lat1)
    lon1_rad = math.radians(lon1)
    lat2_rad = math.radians(lat2)
    lon2_rad = math.radians(lon2)
    
    dlon = lon2_rad - lon1_rad
    
    # Bearing formula
    y = math.sin(dlon) * math.cos(lat2_rad)
    x = (math.cos(lat1_rad) * math.sin(lat2_rad) -
         math.sin(lat1_rad) * math.cos(lat2_rad) * math.cos(dlon))
    
    bearing_rad = math.atan2(y, x)
    bearing_deg = math.degrees(bearing_rad)
    
    # Normalize to 0-360°
    bearing_deg = (bearing_deg + 360) % 360
    
    return bearing_deg


def analyze_mission_route(
    waypoints: List[Dict],
    asset_type: str,
    battery_pct: float = 100.0
) -> RouteAnalysis:
    """
    Analyze a multi-waypoint route for distance, bearing, and battery consumption.
    
    Args:
        waypoints: List of dicts with 'latitude' and 'longitude' keys
        asset_type: Asset type ("uav", "auv", "drone")
        battery_pct: Starting battery percentage (default 100.0)
    
    Returns:
        RouteAnalysis with complete mission assessment
    
    Raises:
        ValueError: If waypoints invalid or asset type unknown
    
    Educational Note:
    This function:
    1. Validates all waypoints
    2. Calculates distance for each leg (Haversine)
    3. Calculates bearing for each leg
    4. Estimates battery consumption (asset-specific rates)
    5. Checks 25% battery reserve rule
    6. Flags safety violations
    """
    
    # Validate inputs
    if not waypoints or len(waypoints) < 2:
        raise ValueError("At least 2 waypoints required for route analysis")
    
    asset_type_lower = asset_type.lower()
    if asset_type_lower not in BATTERY_CONSUMPTION_RATES:
        raise ValueError(
            f"Unknown asset type '{asset_type}'. "
            f"Supported: {list(BATTERY_CONSUMPTION_RATES.keys())}"
        )
    
    if not 0 <= battery_pct <= 100:
        raise ValueError(f"Battery percentage {battery_pct} out of range (0-100)")
    
    # Validate and parse waypoints
    try:
        validated_waypoints = [Waypoint(**wp) for wp in waypoints]
    except Exception as e:
        raise ValueError(f"Invalid waypoint data: {e}")
    
    logger.info(
        f"[Route Analysis] Analyzing {len(waypoints)}-waypoint route for {asset_type} "
        f"with {battery_pct}% battery"
    )
    
    # Calculate distances and bearings for each leg
    leg_distances = []
    leg_bearings = []
    total_distance = 0.0
    
    for i in range(len(validated_waypoints) - 1):
        wp1 = validated_waypoints[i]
        wp2 = validated_waypoints[i + 1]
        
        # Calculate leg distance
        distance = haversine_distance(wp1.latitude, wp1.longitude, wp2.latitude, wp2.longitude)
        leg_distances.append(round(distance, 2))
        total_distance += distance
        
        # Calculate leg bearing
        bearing = calculate_bearing(wp1.latitude, wp1.longitude, wp2.latitude, wp2.longitude)
        leg_bearings.append(round(bearing, 1))
    
    # Calculate battery consumption
    consumption_rate = BATTERY_CONSUMPTION_RATES[asset_type_lower]
    projected_consumption = total_distance * consumption_rate
    battery_reserve = battery_pct - projected_consumption
    reserve_violated = battery_reserve < MINIMUM_RESERVE_PCT
    
    # Generate warnings
    warnings = []
    
    if reserve_violated:
        warnings.append(
            f"CRITICAL: Battery reserve {battery_reserve:.1f}% is below minimum {MINIMUM_RESERVE_PCT}% "
            f"(consumption: {projected_consumption:.1f}% for {total_distance:.1f} NM route)"
        )
    
    if battery_reserve < 0:
        warnings.append(
            f"ABORT: Route exceeds total battery capacity by {-battery_reserve:.1f}% "
            "(mission impossible without refueling)"
        )
    
    if battery_reserve < 10 and battery_reserve >= 0:
        warnings.append(
            f"WARNING: Battery reserve critically low ({battery_reserve:.1f}%), "
            "no margin for unexpected conditions"
        )
    
    # Estimate duration (simple model based on typical cruise speeds)
    typical_speeds_knots = {
        "uav": 50.0,      # UAV cruise speed: 50 knots
        "auv": 3.0,       # AUV cruise speed: 3 knots
        "drone": 50.0     # Alias for UAV
    }
    cruise_speed = typical_speeds_knots.get(asset_type_lower, 10.0)
    estimated_duration = total_distance / cruise_speed
    
    logger.info(
        f"[Route Analysis] Total: {total_distance:.1f} NM, "
        f"Consumption: {projected_consumption:.1f}%, "
        f"Reserve: {battery_reserve:.1f}%, "
        f"Violation: {reserve_violated}"
    )
    
    return RouteAnalysis(
        waypoints=[{'latitude': wp.latitude, 'longitude': wp.longitude} for wp in validated_waypoints],
        asset_type=asset_type,
        total_distance_nm=round(total_distance, 2),
        leg_distances_nm=leg_distances,
        leg_bearings_deg=leg_bearings,
        estimated_duration_hours=round(estimated_duration, 2),
        projected_battery_consumption_pct=round(projected_consumption, 1),
        battery_reserve_pct=round(battery_reserve, 1),
        reserve_rule_violated=reserve_violated,
        analysis_warnings=warnings
    )
