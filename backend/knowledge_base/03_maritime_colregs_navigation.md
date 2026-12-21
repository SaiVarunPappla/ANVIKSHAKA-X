# Maritime Navigation and COLREGs Safety

## International Regulations for Preventing Collisions at Sea (COLREGs)

### Fundamental Navigation Rules

#### Rule 5: Lookout
- Maintain a proper lookout at all times using all available means
- For unmanned assets: Continuous radar, AIS, and visual sensor monitoring
- Human operator must monitor telemetry and navigation data
- Enhanced lookout required in restricted visibility or high-traffic areas

#### Rule 6: Safe Speed
- Always proceed at a safe speed appropriate to conditions
- UAV cruise speed: 50 knots (reduce to 30 knots in coastal waters)
- AUV cruise speed: 3 knots (increase if collision avoidance needed)
- Surface vessels: Adjust speed based on visibility, traffic density, and sea state

#### Rule 8: Action to Avoid Collision
- Take early and substantial action to avoid collision
- Minimum avoidance distance for unmanned assets: 1 nautical mile from surface traffic
- Alter course rather than speed (more visible to other vessels)
- If in doubt, stop or slow down

#### Rule 13: Overtaking
- Overtaking vessel must keep clear of the vessel being overtaken
- UAVs overflying vessels: Minimum altitude 500 feet
- AUVs passing submerged: Minimum depth 50 meters below vessel draft
- Surface vessels: Standard COLREGs overtaking rules apply

#### Rule 18: Responsibilities Between Vessels
Priority hierarchy (highest to lowest responsibility to give way):
1. Vessels not under command (disabled ships)
2. Vessels restricted in ability to maneuver
3. Vessels engaged in fishing
4. Sailing vessels
5. Power-driven vessels (surface patrol boats)
6. Unmanned assets (UAVs, AUVs) - LOWEST PRIORITY

**Important:** All unmanned assets must give way to ALL manned vessels.

## Navigation Safety Zones

### Coastal Exclusion Zones
- **Minimum offshore distance:** 1 nautical mile from coastline
- **Exceptions:** Designated launch/recovery areas only
- **Reason:** Coastal traffic, fishing vessels, shallow water hazards
- **Violation risk:** Grounding, collision with coastal traffic

### Shipping Lane Restrictions
- **Major shipping lanes:** Cross perpendicular at 90° angle, minimize time in lane
- **Traffic Separation Schemes (TSS):** Follow designated routes or cross at right angles
- **Unmanned asset rule:** Avoid TSS when possible, transit quickly if crossing required
- **Minimum crossing altitude (UAV):** 1000 feet when crossing shipping lanes
- **Minimum passing depth (AUV):** 100 meters when crossing shipping lanes

### Restricted Areas
- **Naval exercise zones:** Check NOTMAR (Notices to Mariners) before mission
- **Fishing grounds:** High traffic density, nets and gear at various depths
- **Anchorages:** Vessels at anchor, avoid within 2 NM radius
- **Pilot boarding areas:** High maneuvering traffic, stay clear
- **Port approaches:** Extreme caution, heavy commercial traffic

### Territorial Waters
- **12 NM limit:** Operations require coordination with coastal authorities
- **Contiguous zone (12-24 NM):** Standard international law applies
- **Exclusive Economic Zone (24-200 NM):** Relatively unrestricted operations
- **High seas (beyond 200 NM):** Full freedom of navigation

## AUV Subsurface Navigation Safety

### Depth Management
- **Minimum safe depth:** 15 meters (avoid surface wave interaction)
- **Traffic avoidance depth:** 100 meters minimum when in shipping lanes
- **Maximum operating depth:** 300 meters (see Asset Envelopes SOP)
- **Safety margin:** Always maintain 50 meters from maximum rated depth

### Subsurface Hazards
- **Fishing nets:** Can extend to 200 meters depth in some areas
- **Underwater cables:** Telecommunications and power cables on seabed
- **Wrecks:** Unmapped obstructions, check nautical charts carefully
- **Submarine traffic:** Potential collision risk (rare but catastrophic)
- **Underwater topography:** Avoid steep slopes, canyons, and seamounts

### Surface Interval Restrictions
AUVs must surface periodically for:
- **GPS position update:** Every 4 hours maximum
- **Communication check:** Every 6 hours or as mission requires
- **Battery status verification:** When consumption exceeds predicted by 10%
- **Weather assessment:** Before surfacing, check wave height via hydrophones

### Emergency Surfacing Procedures
Immediate surface ascent required when:
- Battery drops below 15% (critical reserve)
- Collision detected or imminent
- Depth sensor malfunction
- Loss of navigation system
- Communication loss exceeding 12 hours
- Operator-commanded abort

## UAV Airspace Safety

### Altitude Management
- **Minimum altitude over water:** 500 feet AGL (Above Ground Level)
- **Maximum altitude:** 15,000 feet (service ceiling)
- **Optimal cruise altitude:** 2,000-5,000 feet (fuel efficiency + safety)
- **Weather avoidance altitude:** Climb above clouds when practical

### Airspace Classifications (India)
- **Controlled airspace:** Requires clearance, typically near airports
- **Military exercise areas:** Check NOTAMs before flight
- **Restricted zones:** No-fly zones near sensitive installations
- **Coastal surveillance corridor:** 1-50 NM offshore (typical UAV operating zone)

### Collision Avoidance
- **Manned aircraft priority:** Always yield right-of-way to any manned aircraft
- **Minimum separation:** 1 nautical mile horizontal, 500 feet vertical
- **ADS-B transponder:** Required for all UAV flights (automatic position broadcasting)
- **Visual observers:** Required for flights below 1000 feet or near populated areas

### Weather Avoidance
- **Thunderstorms:** Avoid by at least 20 nautical miles (lightning risk)
- **Heavy precipitation:** Fly around or above (sensor degradation)
- **Strong turbulence:** Reduce speed, increase altitude if possible
- **Icing conditions:** Prohibited operations (no de-icing systems)

## Multi-Asset Coordination

### De-Confliction Procedures
When operating multiple assets in the same area:
- **Altitude separation (UAVs):** Minimum 1000 feet between aircraft
- **Depth separation (AUVs):** Minimum 50 meters vertical separation
- **Lateral separation:** Minimum 2 nautical miles horizontal for same-type assets
- **Communication protocol:** Continuous position updates every 15 minutes

### Coordinated Search Patterns
- **Grid search:** Parallel tracks with 1 NM separation
- **Sector search:** Radial patterns from central point, avoid overlapping sectors
- **Coordinated surveillance:** UAV overhead + AUV subsurface, same geographic area
- **Safety buffer:** 0.5 NM minimum between UAV surface track and AUV position

## Navigation in Restricted Visibility

### Visibility Categories
- **Good visibility:** >5 nautical miles
- **Moderate visibility:** 2-5 nautical miles
- **Restricted visibility:** <2 nautical miles (fog, rain, haze)
- **IMC (Instrument Meteorological Conditions):** UAV flight requires special procedures

### Restricted Visibility Procedures
- **Reduced speed:** 50% of normal cruise speed
- **Enhanced radar monitoring:** Continuous sweep for surface traffic
- **Acoustic signaling (surface vessels):** Sound signals as per COLREGs
- **AUV operations:** Less affected, but surface with extreme caution
- **UAV operations:** Increase altitude, rely on radar/instruments

### Fog Navigation Protocol
When visibility drops below 2 NM:
1. Reduce speed to safe maneuvering speed
2. Activate all navigation lights and beacons
3. Increase sensor monitoring frequency
4. Establish positive position fix every 30 minutes
5. Brief operators on potential emergency procedures
6. Consider mission abort if visibility drops below 1 NM

## Navigational Accuracy and Position Fixing

### GPS Accuracy Standards
- **Standard GPS:** ±10 meters horizontal accuracy (acceptable for most operations)
- **DGPS (Differential GPS):** ±1 meter accuracy (preferred for precise missions)
- **GPS unavailable:** Fallback to inertial navigation (INS) + periodic surface fixes

### Position Fixing Intervals
- **UAVs:** Continuous GPS during flight, position logged every 10 seconds
- **AUVs submerged:** INS navigation, surface for GPS fix every 4 hours
- **Surface vessels:** Continuous GPS + radar position confirmation
- **Dead reckoning error:** Assumed 2% distance error when GPS unavailable

### Chart Datum and Coordinate Systems
- **Standard:** WGS84 (World Geodetic System 1984)
- **Latitude range:** -90° to +90° (South to North)
- **Longitude range:** -180° to +180° (West to East)
- **Operational area:** Bay of Bengal (8°N to 22°N, 80°E to 95°E typical)

## Emergency Navigation Procedures

### Loss of GPS/Navigation System
If primary navigation fails:
1. **Switch to backup navigation:** INS or dead reckoning
2. **Reduce speed:** Minimize error accumulation
3. **Surface/climb for fix:** AUV surface for GPS, UAV climb for better signal
4. **Radio assistance:** Request position confirmation from control
5. **Abort if necessary:** Return to base using last known good position

### Man Overboard (Surface Vessel Operations)
If crew member falls overboard during asset operations:
1. **Immediate action:** "Man overboard" alarm, deploy life ring
2. **Asset priority:** Suspend current operations, recall assets if safe
3. **Search pattern:** Vessel executes Williamson Turn
4. **Asset redeployment:** Use UAV for aerial search if weather permits
5. **Communication:** Alert rescue coordination center

### Collision Risk with Surface Traffic
If unmanned asset on collision course:
1. **Immediate evasive action:** Alter course 30° or more to starboard
2. **Increase separation:** Turn away from traffic until 2 NM clear
3. **Resume mission:** Only after positive confirmation of safe clearance
4. **Report incident:** Log close encounters for mission debrief

## Navigational Hazards in Bay of Bengal

### Seasonal Considerations
- **Southwest Monsoon (June-September):** Strong winds, high seas, reduced visibility
- **Northeast Monsoon (December-February):** Moderate conditions, best operational season
- **Cyclone season (April-May, October-November):** Enhanced weather monitoring

### Regional Hazards
- **Fishing fleets:** Extensive trawler activity, especially near Andaman Islands
- **Shipping traffic:** Major east-west routes through Bay of Bengal
- **Shallow waters:** Extensive shoals near Ganges-Brahmaputra delta
- **Coral reefs:** Around Andaman and Nicobar Islands (avoid subsurface ops)

### Local Traffic Patterns
- **Kolkata-Singapore route:** High commercial traffic (avoid or cross perpendicular)
- **Visakhapatnam approaches:** Naval and commercial traffic (enhanced caution)
- **Andaman Sea routes:** Less traffic, safer for extended operations
- **Coastal fishing zones:** 0-20 NM from shore (high small craft density)

## Communication and Reporting

### Position Reporting Requirements
- **Regular reports:** Every 2 hours during mission
- **Position format:** Latitude, Longitude, Altitude/Depth, Heading, Speed
- **Deviation reports:** Notify control if off-track by >1 NM
- **Close encounter reports:** Report any traffic within 1 NM immediately

### Emergency Communication Protocol
- **Radio frequencies:** Monitor emergency channel 121.5 MHz (aviation), VHF Ch 16 (maritime)
- **Distress priority:** "Mayday" for life-threatening, "Pan-Pan" for urgent
- **Asset emergency:** Automatic beacon activation + GPS position broadcast
- **Operator response:** Acknowledge within 1 minute, initiate recovery procedures

### Navigational Warnings
- **NOTMAR (Notice to Mariners):** Check daily before operations
- **NOTAM (Notice to Airmen):** Check daily for UAV airspace restrictions
- **Weather warnings:** Monitor continuously during mission
- **Traffic advisories:** Monitor AIS and radar for surface traffic updates
