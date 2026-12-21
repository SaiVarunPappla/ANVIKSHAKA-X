# Weather and Sea State Operational Limits

## Douglas Sea State Scale

The Douglas Sea State scale classifies sea conditions from 0 (calm) to 9 (phenomenal):

| State | Wave Height | Description |
|-------|-------------|-------------|
| 0 | 0 m | Calm (glassy) |
| 1 | 0-0.1 m | Calm (rippled) |
| 2 | 0.1-0.5 m | Smooth (wavelets) |
| 3 | 0.5-1.25 m | Slight |
| 4 | 1.25-2.5 m | Moderate |
| 5 | 2.5-4 m | Rough |
| 6 | 4-6 m | Very rough |
| 7 | 6-9 m | High |
| 8 | 9-14 m | Very high |
| 9 | >14 m | Phenomenal |

## Wind Speed Scale

Wind speeds are measured in knots (nautical miles per hour):

- **Light breeze:** 1-10 knots
- **Moderate wind:** 11-20 knots
- **Fresh wind:** 21-30 knots
- **Strong wind:** 31-40 knots
- **Gale:** 41-55 knots
- **Storm:** 56-70 knots
- **Hurricane force:** >70 knots

## UAV Drone Operating Limits

### Maximum Operating Conditions
- **Wind Speed Limit:** 25 knots sustained, 35 knots gust
- **Wave Height Limit:** 2.0 meters (Sea State 4)
- **Visibility:** Minimum 2 nautical miles
- **Temperature Range:** -10°C to 45°C
- **Precipitation:** Light rain acceptable, no operations in heavy rain or thunderstorms

### Operational Ratings
- **Favorable:** Wind <15 knots, waves <1 meter, Sea State 0-3
- **Caution:** Wind 15-25 knots, waves 1-2 meters, Sea State 4
- **Hazardous:** Wind 25-35 knots, waves 2-3 meters, Sea State 4-5
- **Abort:** Wind >35 knots, waves >3 meters, Sea State 6+

### Abort Thresholds
Operations must be immediately terminated when:
- Wind speed exceeding 35 knots
- Wave height exceeding 3.0 meters
- Lightning within 10 nautical miles
- Severe squall conditions
- Visibility below 1 nautical mile
- Battery below critical reserve (see Battery Procedures)

## AUV (Autonomous Underwater Vehicle) Operating Limits

### Surface Transit Limits
When operating at or near the surface:
- **Wind Speed Limit:** 30 knots
- **Wave Height Limit:** 3.0 meters (Sea State 4-5 boundary)
- **Visibility:** 1 nautical mile minimum for safe deployment/recovery

### Submerged Operations
Once submerged below 15 meters depth:
- Operations are largely unaffected by surface weather conditions
- Maximum operating depth: 300 meters
- Must maintain minimum 15% battery reserve for emergency ascent
- Deployment abort triggers: Sea State 6+ at surface (recovery hazard)

### Deployment/Recovery Conditions
- **Maximum safe deployment:** Sea State 5 (2.5-4m waves)
- **Maximum safe recovery:** Sea State 4 (1.25-2.5m waves)
- **Ideal conditions:** Sea State 3 or below

## Surface Vessel Limits

### Small Craft (under 50 tons displacement)
- **Wind Speed Limit:** 35 knots
- **Wave Height Limit:** 4.0 meters (Sea State 5)
- **Return-to-port trigger:** Sea State 6 forecast within 6 hours
- **Minimum freeboard:** 1.5 meters in operational conditions

### Standard Naval Vessels
- **Operational up to:** Sea State 7 (6-9m waves)
- **Reduced speed required:** Sea State 6 and above
- **Full operational capability:** Sea State 5 and below
- **Heavy weather procedures:** Mandatory at Sea State 6+

## Coastal vs. Open Ocean Operations

### Coastal Waters (within 12 NM of shore)
- More restrictive weather limits due to shallow water effects
- Wave heights amplified by bottom interaction
- Current and tidal effects more significant
- UAV limits: Wind 20 knots, waves 1.5 meters
- AUV deployment: Sea State 4 maximum

### Open Ocean (beyond 12 NM)
- Standard operational limits apply
- Longer wave periods reduce impact on small craft
- No bottom effects on wave characteristics
- Full operational envelope available

## Weather Forecasting Requirements

### Pre-Mission Weather Assessment
All missions must assess:
- Current conditions at deployment zone
- 12-hour forecast for entire mission duration
- 24-hour extended forecast for mission area
- Lightning probability within 20 NM radius
- Frontal system passage timing

### In-Mission Weather Monitoring
Continuous monitoring required for:
- Wind speed and direction changes
- Barometric pressure trends (rapid drops indicate storms)
- Wave height increases
- Visibility degradation
- Approaching squall lines or thunderstorms

### Abort Decision Points
Mission abort decisions must be made when:
- Forecast deteriorates below operational limits
- Actual conditions exceed predicted by >20%
- Sudden weather changes indicate unstable conditions
- Asset telemetry shows environmental stress
- Recovery conditions forecast to exceed Sea State 5

## Seasonal Considerations

### Bay of Bengal Monsoon Season (June-September)
- Increased thunderstorm activity
- Higher baseline Sea State (typically 3-5)
- Reduced operational windows
- Enhanced pre-mission weather analysis required
- Consider mission postponement for critical operations

### Winter Northeast Monsoon (December-February)
- Lower Sea State averages (typically 2-4)
- More favorable conditions for extended operations
- Cooler temperatures beneficial for asset thermal management
- Preferred season for multi-day missions
