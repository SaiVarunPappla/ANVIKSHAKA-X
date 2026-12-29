"""
Tactical Tools API Router - Marine Weather and Route Analysis

Provides REST API access to real-time tactical calculation tools:
- Live marine weather from Open-Meteo
- Nautical route analysis with battery validation
"""

import logging
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from typing import List, Dict

from tools.marine_weather import get_live_marine_weather, MarineWeatherData
from tools.nautical_math import analyze_mission_route, RouteAnalysis

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tools", tags=["tools"])


# === REQUEST MODELS ===

class RouteCheckRequest(BaseModel):
    """
    Route analysis request.
    
    Educational Note:
    This checks whether a multi-waypoint route is safe given the asset's
    battery capacity and the 25% reserve rule.
    """
    waypoints: List[Dict] = Field(
        ...,
        description="List of waypoints with 'latitude' and 'longitude' keys",
        min_items=2
    )
    asset_type: str = Field(
        ...,
        description="Asset type: 'uav', 'auv', or 'drone'",
        example="uav"
    )
    battery_pct: float = Field(
        100.0,
        description="Starting battery percentage (0-100)",
        ge=0,
        le=100
    )


# === ENDPOINTS ===

@router.get("/marine-weather", response_model=MarineWeatherData)
async def get_marine_weather(
    lat: float = Query(..., description="Latitude (-90 to 90)", ge=-90, le=90),
    lon: float = Query(..., description="Longitude (-180 to 180)", ge=-180, le=180)
):
    """
    Fetch live marine weather conditions from Open-Meteo APIs.
    
    Args:
        lat: Location latitude (WGS84)
        lon: Location longitude (WGS84)
    
    Returns:
        MarineWeatherData with current conditions, Douglas Sea State, and operational rating
    
    Educational Note:
    This calls REAL, LIVE weather APIs to get current ocean conditions:
    - Wave height and swell period from Open-Meteo Marine API
    - Wind speed and direction from Open-Meteo Weather API
    - Douglas Sea State calculated from wave height (0-9 scale)
    - Operational rating based on UAV/AUV safety thresholds
    
    Example coordinates:
    - Visakhapatnam: lat=17.6868, lon=83.2185
    - Mumbai: lat=18.9388, lon=72.8356
    - Bay of Bengal center: lat=15, lon=88
    """
    logger.info(f"[Tools API] Marine weather request for ({lat}, {lon})")
    
    try:
        weather_data = await get_live_marine_weather(lat, lon)
        return weather_data
    except ValueError as e:
        logger.error(f"[Tools API] Marine weather error: {e}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"[Tools API] Unexpected error fetching marine weather: {e}")
        raise HTTPException(status_code=500, detail=f"Weather fetch failed: {str(e)}")


@router.post("/route-check", response_model=RouteAnalysis)
async def check_mission_route(request: RouteCheckRequest):
    """
    Analyze a mission route for distance, bearing, and battery validation.
    
    Args:
        request: Route check request with waypoints, asset type, and battery level
    
    Returns:
        RouteAnalysis with complete route assessment and safety warnings
    
    Educational Note:
    This tool performs:
    1. **Distance calculation**: Haversine formula for great-circle distance on Earth
    2. **Bearing calculation**: Compass heading for each route leg (0-360°)
    3. **Battery consumption**: Asset-specific rates (UAV: 2% per NM, AUV: 1.5% per NM)
    4. **Reserve validation**: Checks 25% minimum battery reserve rule
    5. **Safety warnings**: Flags routes that violate operational limits
    
    Example waypoints:
    - Visakhapatnam to offshore: [{"latitude": 17.6868, "longitude": 83.2185}, {"latitude": 17.5, "longitude": 84.0}]
    
    The 25% reserve rule ensures:
    - 15% for unexpected headwinds or currents
    - 10% emergency margin for equipment degradation
    
    If reserve < 25%: Mission is unsafe, reduce distance or use different asset.
    """
    logger.info(
        f"[Tools API] Route check for {request.asset_type} "
        f"with {len(request.waypoints)} waypoints, {request.battery_pct}% battery"
    )
    
    try:
        analysis = analyze_mission_route(
            waypoints=request.waypoints,
            asset_type=request.asset_type,
            battery_pct=request.battery_pct
        )
        
        logger.info(
            f"[Tools API] Route analysis: {analysis.total_distance_nm:.1f} NM, "
            f"consumption: {analysis.projected_battery_consumption_pct:.1f}%, "
            f"reserve: {analysis.battery_reserve_pct:.1f}%, "
            f"violation: {analysis.reserve_rule_violated}"
        )
        
        return analysis
        
    except ValueError as e:
        logger.error(f"[Tools API] Route check error: {e}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"[Tools API] Unexpected error in route check: {e}")
        raise HTTPException(status_code=500, detail=f"Route analysis failed: {str(e)}")
