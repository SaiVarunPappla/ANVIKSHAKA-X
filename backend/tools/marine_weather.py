"""
Marine Weather Tool - Live Ocean Conditions from Open-Meteo APIs

Educational Concepts:
- **Douglas Sea State**: Standard 0-9 scale measuring wave height and sea conditions
- **Operational Rating**: Safety assessment combining wind and wave thresholds
- **Open-Meteo**: Free weather API (no authentication required)

This tool fetches REAL live marine weather data for any coordinates on Earth.
"""

import logging
import httpx
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)


class MarineWeatherData(BaseModel):
    """
    Live marine weather conditions at a specific location.
    
    Educational Note:
    This model combines data from two API calls:
    1. Marine API: wave height, swell data, ocean currents
    2. Weather API: wind speed and direction
    """
    latitude: float = Field(..., description="Location latitude (WGS84)")
    longitude: float = Field(..., description="Location longitude (WGS84)")
    wave_height_m: float = Field(..., description="Significant wave height in meters")
    swell_period_s: Optional[float] = Field(None, description="Swell wave period in seconds")
    wind_speed_knots: float = Field(..., description="Wind speed in knots")
    wind_direction_deg: Optional[float] = Field(None, description="Wind direction in degrees (0-360)")
    douglas_sea_state: int = Field(..., description="Douglas Sea State (0-9)")
    operational_rating: str = Field(..., description="favorable / caution / hazardous / abort")
    timestamp: datetime = Field(default_factory=datetime.utcnow, description="Data timestamp (UTC)")


def calculate_douglas_sea_state(wave_height_m: float) -> int:
    """
    Calculate Douglas Sea State from wave height.
    
    Douglas Sea State Scale:
    0: 0m (calm/glassy)
    1: 0-0.1m (calm/rippled)
    2: 0.1-0.5m (smooth)
    3: 0.5-1.25m (slight)
    4: 1.25-2.5m (moderate)
    5: 2.5-4m (rough)
    6: 4-6m (very rough)
    7: 6-9m (high)
    8: 9-14m (very high)
    9: >14m (phenomenal)
    
    Educational Note:
    This scale is used by mariners worldwide to describe sea conditions.
    It's based on significant wave height (average of highest 1/3 of waves).
    """
    if wave_height_m == 0:
        return 0
    elif wave_height_m <= 0.1:
        return 1
    elif wave_height_m <= 0.5:
        return 2
    elif wave_height_m <= 1.25:
        return 3
    elif wave_height_m <= 2.5:
        return 4
    elif wave_height_m <= 4.0:
        return 5
    elif wave_height_m <= 6.0:
        return 6
    elif wave_height_m <= 9.0:
        return 7
    elif wave_height_m <= 14.0:
        return 8
    else:
        return 9


def calculate_operational_rating(wave_height_m: float, wind_speed_knots: float) -> str:
    """
    Calculate operational safety rating based on weather conditions.
    
    Ratings:
    - favorable: Safe for all operations (waves <1m AND wind <15kt)
    - caution: Restricted operations (waves 1-2m OR wind 15-25kt)
    - hazardous: Limited operations (waves 2-4m OR wind 25-35kt)
    - abort: Mission abort recommended (waves >4m OR wind >35kt)
    
    Educational Note:
    These thresholds are based on typical UAV and AUV operational limits.
    Real missions would check specific asset limits from SOPs.
    """
    # Abort conditions (critical)
    if wave_height_m > 4.0 or wind_speed_knots > 35:
        return "abort"
    
    # Hazardous conditions
    elif wave_height_m > 2.0 or wind_speed_knots > 25:
        return "hazardous"
    
    # Caution conditions
    elif wave_height_m > 1.0 or wind_speed_knots > 15:
        return "caution"
    
    # Favorable conditions
    else:
        return "favorable"


async def get_live_marine_weather(latitude: float, longitude: float) -> MarineWeatherData:
    """
    Fetch live marine weather conditions from Open-Meteo APIs.
    
    Args:
        latitude: Location latitude (-90 to 90)
        longitude: Location longitude (-180 to 180)
    
    Returns:
        MarineWeatherData with current conditions
    
    Raises:
        ValueError: If coordinates invalid or API request fails
    
    Educational Note:
    This makes TWO API calls:
    1. Marine API for wave/ocean data
    2. Weather API for wind data
    
    Both are FREE services with no API key required!
    """
    
    # Validate coordinates
    if not (-90 <= latitude <= 90):
        raise ValueError(f"Invalid latitude: {latitude} (must be -90 to 90)")
    if not (-180 <= longitude <= 180):
        raise ValueError(f"Invalid longitude: {longitude} (must be -180 to 180)")
    
    logger.info(f"[Marine Weather] Fetching data for ({latitude}, {longitude})")
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            
            # 1. Fetch marine data (waves, swell)
            marine_url = "https://marine-api.open-meteo.com/v1/marine"
            marine_params = {
                "latitude": latitude,
                "longitude": longitude,
                "current": "wave_height,swell_wave_height,swell_wave_period"
            }
            
            marine_response = await client.get(marine_url, params=marine_params)
            marine_response.raise_for_status()
            marine_data = marine_response.json()
            
            # 2. Fetch weather data (wind)
            weather_url = "https://api.open-meteo.com/v1/forecast"
            weather_params = {
                "latitude": latitude,
                "longitude": longitude,
                "current": "wind_speed_10m,wind_direction_10m"
            }
            
            weather_response = await client.get(weather_url, params=weather_params)
            weather_response.raise_for_status()
            weather_data = weather_response.json()
        
        # Extract data
        marine_current = marine_data.get("current", {})
        weather_current = weather_data.get("current", {})
        
        # Wave height (use regular wave height, fallback to swell if unavailable)
        wave_height_m = marine_current.get("wave_height", 0.0)
        if wave_height_m is None or wave_height_m == 0:
            wave_height_m = marine_current.get("swell_wave_height", 0.0) or 0.0
        
        swell_period_s = marine_current.get("swell_wave_period")
        
        # Wind speed (convert m/s to knots: 1 m/s ≈ 1.944 knots)
        wind_speed_ms = weather_current.get("wind_speed_10m", 0.0) or 0.0
        wind_speed_knots = wind_speed_ms * 1.944
        
        wind_direction_deg = weather_current.get("wind_direction_10m")
        
        # Calculate derived values
        douglas_sea_state = calculate_douglas_sea_state(wave_height_m)
        operational_rating = calculate_operational_rating(wave_height_m, wind_speed_knots)
        
        logger.info(
            f"[Marine Weather] Wave: {wave_height_m}m, Wind: {wind_speed_knots:.1f}kt, "
            f"Sea State: {douglas_sea_state}, Rating: {operational_rating}"
        )
        
        return MarineWeatherData(
            latitude=latitude,
            longitude=longitude,
            wave_height_m=round(wave_height_m, 2),
            swell_period_s=round(swell_period_s, 1) if swell_period_s else None,
            wind_speed_knots=round(wind_speed_knots, 1),
            wind_direction_deg=round(wind_direction_deg, 0) if wind_direction_deg else None,
            douglas_sea_state=douglas_sea_state,
            operational_rating=operational_rating
        )
        
    except httpx.HTTPError as e:
        logger.error(f"[Marine Weather] HTTP error: {e}")
        raise ValueError(f"Failed to fetch marine weather data: {e}")
    except Exception as e:
        logger.error(f"[Marine Weather] Unexpected error: {e}")
        raise ValueError(f"Marine weather fetch failed: {e}")


def get_live_marine_weather_sync(latitude: float, longitude: float) -> MarineWeatherData:
    """
    Synchronous version of get_live_marine_weather.
    Uses httpx.Client instead of AsyncClient to avoid asyncio event loop conflicts.
    """
    # Validate coordinates
    if not (-90 <= latitude <= 90):
        raise ValueError(f"Invalid latitude: {latitude} (must be -90 to 90)")
    if not (-180 <= longitude <= 180):
        raise ValueError(f"Invalid longitude: {longitude} (must be -180 to 180)")
    
    logger.info(f"[Marine Weather] Fetching data for ({latitude}, {longitude})")
    
    try:
        with httpx.Client(timeout=15.0) as client:
            
            # 1. Fetch marine data (waves, swell)
            marine_url = "https://marine-api.open-meteo.com/v1/marine"
            marine_params = {
                "latitude": latitude,
                "longitude": longitude,
                "current": "wave_height,swell_wave_height,swell_wave_period"
            }
            
            marine_response = client.get(marine_url, params=marine_params)
            marine_response.raise_for_status()
            marine_data = marine_response.json()
            
            # 2. Fetch weather data (wind)
            weather_url = "https://api.open-meteo.com/v1/forecast"
            weather_params = {
                "latitude": latitude,
                "longitude": longitude,
                "current": "wind_speed_10m,wind_direction_10m"
            }
            
            weather_response = client.get(weather_url, params=weather_params)
            weather_response.raise_for_status()
            weather_data = weather_response.json()
        
        # Extract data
        marine_current = marine_data.get("current", {})
        weather_current = weather_data.get("current", {})
        
        # Wave height (use regular wave height, fallback to swell if unavailable)
        wave_height_m = marine_current.get("wave_height", 0.0)
        if wave_height_m is None or wave_height_m == 0:
            wave_height_m = marine_current.get("swell_wave_height", 0.0) or 0.0
        
        swell_period_s = marine_current.get("swell_wave_period")
        
        # Wind speed (convert m/s to knots: 1 m/s ≈ 1.944 knots)
        wind_speed_ms = weather_current.get("wind_speed_10m", 0.0) or 0.0
        wind_speed_knots = wind_speed_ms * 1.944
        
        wind_direction_deg = weather_current.get("wind_direction_10m")
        
        # Calculate derived values
        douglas_sea_state = calculate_douglas_sea_state(wave_height_m)
        operational_rating = calculate_operational_rating(wave_height_m, wind_speed_knots)
        
        logger.info(
            f"[Marine Weather] Wave: {wave_height_m}m, Wind: {wind_speed_knots:.1f}kt, "
            f"Sea State: {douglas_sea_state}, Rating: {operational_rating}"
        )
        
        return MarineWeatherData(
            latitude=latitude,
            longitude=longitude,
            wave_height_m=round(wave_height_m, 2),
            swell_period_s=round(swell_period_s, 1) if swell_period_s else None,
            wind_speed_knots=round(wind_speed_knots, 1),
            wind_direction_deg=round(wind_direction_deg, 0) if wind_direction_deg else None,
            douglas_sea_state=douglas_sea_state,
            operational_rating=operational_rating
        )
        
    except httpx.HTTPError as e:
        logger.error(f"[Marine Weather] HTTP error: {e}")
        raise ValueError(f"Failed to fetch marine weather data: {e}")
    except Exception as e:
        logger.error(f"[Marine Weather] Unexpected error: {e}")
        raise ValueError(f"Marine weather fetch failed: {e}")
