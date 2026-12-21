# Asset Operational Envelopes

## UAV Drone Specifications

### Physical Characteristics
- **Type:** Fixed-wing surveillance UAV
- **Wingspan:** 3.5 meters
- **Weight:** 25 kg (fully loaded)
- **Payload capacity:** 5 kg (cameras, sensors)
- **Launch method:** Catapult or hand-launch
- **Recovery method:** Net capture or parachute

### Performance Envelope
- **Maximum range:** 120 nautical miles (one-way)
- **Endurance:** 8 hours at cruise speed
- **Cruise speed:** 50 knots (25.7 m/s)
- **Maximum speed:** 80 knots
- **Service ceiling:** 15,000 feet (4,572 meters)
- **Operational altitude:** 500-10,000 feet typical

### Battery and Power
- **Battery type:** Lithium polymer (LiPo)
- **Total capacity:** 100% = 8 hours flight time
- **Battery consumption rate:** 2% per nautical mile traveled
- **Minimum reserve required:** 25% for safe return-to-base
- **Critical battery level:** 15% (triggers automatic return)
- **Emergency procedures battery:** 10% (triggers emergency landing protocol)

### Battery Reserve Rule for UAVs
**Mandatory 25% Battery Reserve:**
- All mission routes must maintain at least 25% battery reserve upon return
- Battery planning calculation: `Reserve = Starting Battery - (Distance × 2% per NM)`
- Example: 100 NM round trip = 100 × 2% = 200% consumed (VIOLATES 25% rule)
- Maximum safe range with 25% reserve: 37.5 NM one-way (75 NM round trip)
- Always plan for 10% weather contingency on top of base calculation

### Environmental Limits
- **Wind tolerance:** 25 knots (see Weather SOP)
- **Temperature range:** -10°C to 45°C
- **Altitude ceiling:** 15,000 feet
- **Precipitation:** Light rain only, no ice or heavy rain

## AUV (Autonomous Underwater Vehicle) Specifications

### Physical Characteristics
- **Type:** Torpedo-shaped reconnaissance AUV
- **Length:** 4.2 meters
- **Diameter:** 0.53 meters
- **Weight:** 240 kg (dry), 250 kg (operational)
- **Buoyancy:** Neutral when submerged
- **Hull material:** Corrosion-resistant aluminum alloy

### Performance Envelope
- **Maximum range:** 200 nautical miles (submerged, one-way)
- **Endurance:** 48 hours at cruise speed (3 knots)
- **Cruise speed:** 3 knots (1.5 m/s)
- **Maximum speed:** 8 knots (sprint mode, high battery drain)
- **Maximum operating depth:** 300 meters
- **Typical operating depth:** 50-100 meters
- **Minimum safe depth:** 15 meters (to avoid surface wave effects)

### Battery and Power
- **Battery type:** Rechargeable lithium-ion banks
- **Total capacity:** 100% = 48 hours cruise / 200 NM range
- **Battery consumption rate:** 1.5% per nautical mile at cruise speed
- **Sprint mode consumption:** 4% per nautical mile (use sparingly)
- **Minimum reserve required:** 25% for safe return and emergency ascent
- **Critical battery level:** 15% (triggers automatic return)
- **Emergency ascent reserve:** 10% (minimum for safe surface ascent)

### Battery Reserve Rule for AUVs
**Mandatory 25% Battery Reserve:**
- AUVs must maintain 25% battery upon mission completion
- Battery planning: `Reserve = Starting Battery - (Distance × 1.5% per NM)`
- Example: 150 NM round trip = 150 × 1.5% = 225% (VIOLATES reserve rule)
- Maximum safe range with 25% reserve: 50 NM one-way (100 NM round trip)
- Emergency ascent requires 10% minimum battery from any depth

### Environmental Limits
- **Surface wind limit:** 30 knots (for deployment/recovery)
- **Surface wave limit:** Sea State 4 (2.5m) for recovery
- **Depth limit:** 300 meters absolute maximum
- **Current tolerance:** Up to 2 knots drift compensation
- **Temperature range:** -2°C to 35°C (water temp)

### Depth Safety Margins
- **Test depth:** 300 meters (maximum rated depth)
- **Operational depth:** 250 meters (normal safe limit)
- **Crush depth:** 400 meters (catastrophic failure zone - NEVER APPROACH)
- **Safety factor:** Always operate at least 50 meters below test depth

## Surface Vessel Specifications

### Patrol Boat (Primary Launch Platform)
- **Type:** Fast patrol boat
- **Length:** 32 meters
- **Displacement:** 180 tons
- **Maximum speed:** 28 knots
- **Cruise speed:** 18 knots
- **Endurance:** 500 nautical miles at cruise
- **Sea state capability:** Sea State 6 (maximum safe operation)
- **Fuel reserve rule:** 20% minimum for safe return

### Mission Support Vessel
- **Type:** Ocean-going support vessel
- **Length:** 55 meters
- **Displacement:** 850 tons
- **Maximum speed:** 16 knots
- **Cruise speed:** 12 knots
- **Endurance:** 2000 nautical miles
- **Sea state capability:** Sea State 7 (reduced speed at Sea State 6+)
- **Fuel reserve rule:** 15% minimum for safe return

## Torpedo/UUV Specifications

### Lightweight Torpedo
- **Type:** Autonomous guided torpedo
- **Length:** 3.3 meters
- **Diameter:** 324 mm (12.75 inches)
- **Weight:** 290 kg
- **Maximum range:** 15 nautical miles
- **Maximum speed:** 40 knots (sprint mode)
- **Endurance:** 20 minutes at high speed
- **Maximum depth:** 500 meters
- **Guidance:** Active/passive sonar, wire guidance optional

### Battery and Fuel
- **Power type:** Silver-zinc battery (non-rechargeable)
- **Burn time:** 20 minutes at 40 knots, 60 minutes at 20 knots
- **Range calculation:** Distance-dependent, not percentage-based
- **No reserve requirement:** Single-use weapon system

## Launch Platform Operational Envelopes

### Submarine Launch
- **Depth range:** 15-150 meters (torpedo tube launch)
- **Speed limit:** 8 knots (for safe launch)
- **Sea state independence:** Submerged launches unaffected by surface conditions
- **Asset types:** Torpedoes, UUVs

### Surface Ship Launch
- **UAV launch conditions:** Sea State 4 or below, wind <25 knots
- **AUV deployment:** Sea State 4 or below, wind <30 knots
- **Recovery conditions:** Sea State 4 for AUVs, Sea State 3 for UAVs (net capture)

### Shore-Based Launch
- **UAV catapult launch:** Wind <30 knots, any sea state
- **Range advantage:** Longer mission range due to no return-to-ship constraint
- **Recovery:** Must have designated recovery site within range

## Multi-Asset Mission Planning

### Range Bubble Analysis
When planning missions with multiple assets:
- **Calculate individual range bubbles:** Each asset has different endurance
- **Account for 25% battery reserve:** Reduces effective operational radius
- **Weather contingency:** Add 10% buffer for adverse conditions
- **Coordination points:** Plan waypoints within all asset range bubbles

### Example Multi-Asset Calculation
**Scenario:** UAV + AUV joint surveillance mission

**UAV Constraints:**
- Max range: 120 NM one-way
- Battery reserve (25%): Reduces to 90 NM effective
- Weather buffer (10%): Final range = 81 NM one-way

**AUV Constraints:**
- Max range: 200 NM one-way
- Battery reserve (25%): Reduces to 150 NM effective
- Weather buffer (10%): Final range = 135 NM one-way

**Mission Radius:** Limited by UAV = 81 NM (most restrictive asset)

## Asset Maintenance and Service Life

### UAV Maintenance Intervals
- **Pre-flight inspection:** Every mission
- **Post-flight inspection:** Every mission
- **Battery replacement:** Every 50 flight hours
- **Propulsion service:** Every 100 flight hours
- **Major overhaul:** Every 500 flight hours or 12 months

### AUV Maintenance Intervals
- **Pre-deployment check:** Every mission
- **Post-mission inspection:** Every mission
- **Battery service:** Every 200 hours or 6 months
- **Pressure hull inspection:** Every 50 dives or 6 months
- **Major overhaul:** Every 1000 hours or 18 months

### Operational Hour Limits
- **UAV daily limit:** 2 missions or 16 flight hours (whichever is less)
- **AUV daily limit:** 1 deep mission (>150m) or 2 shallow missions (<100m)
- **Minimum rest period:** 4 hours between missions for equipment cooldown

## Emergency Procedures Summary

### UAV Critical Battery Emergency
When battery drops below 15%:
1. Automatic return-to-base initiated
2. Direct flight path to recovery point
3. Altitude optimization for maximum glide ratio
4. Emergency beacon activated
5. If battery reaches 10%: Emergency landing at nearest suitable location

### AUV Critical Battery Emergency
When battery drops below 15%:
1. Mission abort and return-to-base initiated
2. Surface ascent if battery drops below 10%
3. Emergency beacon activation at surface
4. Drift mode to conserve remaining power
5. GPS position broadcasting every 5 minutes

### Asset Recovery Priority
In deteriorating weather or multi-asset emergency:
1. **First priority:** UAVs (most weather-sensitive)
2. **Second priority:** AUVs at surface (vulnerable to wave damage)
3. **Third priority:** AUVs submerged (can wait out weather)
4. **Last priority:** Drifting assets with beacons (recoverable later)
