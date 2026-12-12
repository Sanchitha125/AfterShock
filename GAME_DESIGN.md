# AFTERSHOCK — Game Design Document

## 1. Game Vision

AFTERSHOCK is a browser-based 3D city-building and disaster-resilience simulator.

The player is not simply placing buildings until a resilience percentage increases. The player develops a growing city, earns the trust of residents, expands into new districts, and prepares for increasingly severe natural hazards. Every construction decision must balance growth, cost, safety, service coverage, and limited time.

The central experience should be:

> **Expand land, attract residents, protect the population, survive disasters, rebuild, and become a stronger city.**

The game should feel like a realistic, tense, and hopeful reconstruction simulation rather than a collection of disconnected building-placement mechanics.

---

## 2. Intended Player Experience

A normal playable cycle should follow this sequence:

1. The player starts with a small unlocked area and some credits.
2. The player builds homes, roads, power, water, drainage, and essential services.
3. Adequate services attract new residents.
4. Population growth creates more tax income and demand for additional services.
5. The player purchases an adjacent district or specialized district.
6. A disaster forecast warns about an approaching hazard.
7. The player spends the remaining time strengthening exposed areas.
8. The disaster affects specific districts and buildings.
9. Residents may be injured, die, or leave if the city performs poorly.
10. The player repairs infrastructure and rebuilds public trust.
11. The cycle repeats with larger populations, stronger hazards, and more expansion options.

The player should always understand:

- What is happening
- Why it is happening
- What consequences will follow
- Which action is available to reduce the risk

---

## 3. Core Gameplay Loop

```text
Plan current city
    ↓
Buy or unlock land
    ↓
Build essential infrastructure
    ↓
Attract residents
    ↓
Receive tax and trade income
    ↓
Receive disaster forecast
    ↓
Strengthen vulnerable districts
    ↓
Experience a disaster
    ↓
Handle casualties and damaged buildings
    ↓
Repair and rebuild trust
    ↓
Unlock larger or riskier districts
```

Each loop should take approximately 5–15 minutes in the full game. The most important difference from the current prototype is that every system must influence another system.

Examples:

- Homes attract population only when water and power are available.
- Population creates income and jobs.
- High population creates greater disaster losses.
- Roads determine whether emergency vehicles and evacuation routes function.
- Resilience determines future hazard severity.
- Damaged services reduce population growth and trust.
- Repeated disasters encourage residents to leave.
- Successful preparation improves trust and attracts new residents.

---

## 4. Open-World and District Expansion

### 4.1 Map Structure

The $12\times12$ tile map should not be fully available at the beginning.

The map should be divided into districts, for example:

- **Central District** — safe starting area
- **Old Town** — dense, historic, moderately seismic risk
- **Riverside District** — inexpensive land and high monsoon/flood risk
- **Coastal District** — valuable land and high tsunami risk
- **Industrial District** — jobs and power, but higher pollution and evacuation risk
- **Hillside District** — earthquake risk and difficult construction
- **Green Belt** — limited development, high flood and heat mitigation value

Each district must contain:

- A visible boundary
- A purchase cost
- Multiple buildable and non-buildable tiles
- District-specific hazard multipliers
- Population capacity
- Income potential
- Unlock requirements
- A narrative description

### 4.2 Locked Areas

Locked areas should be visually obvious:

- Fog or translucent barriers
- Fences or construction tape
- Dimmed tile colors
- District labels
- A purchase panel
- A clear view of potential benefits and risks

The player should be able to inspect a locked district before purchasing it. Buying land should not unlock the entire area instantly. A district can be released in stages:

1. Survey
2. Land purchase
3. Basic road connection
4. Utility access
5. Full construction clearance

This gives each expansion a meaningful cost and preparation stage.

### 4.3 Land Purchase Rules

Land purchase should consider:

- Available city funds
- Population level
- Infrastructure connections
- Unlock prerequisites
- District risk level
- Required land or planning contracts

Example:

```text
Riverside District
Cost: ₹8,000
Available tiles: 18
Flood risk: High
Construction: Easy
Population appeal: High
Starting resilience: 20%
Required: Complete the pipe puzzle
```

### 4.4 District Types

#### Central District

- Low land cost
- Low disaster risk
- Best starting position
- Limited total area

#### Old Town

- High population density
- Narrow roads
- High seismic vulnerability
- Historically valuable buildings
- Expensive retrofitting

#### Riverside District

- Low land cost
- High monsoon risk
- Requires drains and pumps
- Good commercial growth
- High wetland benefit

#### Coastal District

- High value and high population appeal
- Requires sea walls
- High tsunami risk
- Valuable for tourism and trade

#### Industrial District

- Generates jobs and income
- Requires power and fire response
- Greater pollution risk
- Limits residential desirability

#### Hillside District

- Difficult terrain
- Earthquake and landslide risk
- Reduced construction capacity
- Strong future value

---

## 5. Population System

### 5.1 Population Model

Population must become a core resource rather than a calculated decorative number.

The game should track separate values:

- **Population** — currently living in the city
- **Housing Capacity** — maximum resident capacity
- **Effective Capacity** — capacity supported by essential services
- **Incoming Residents** — residents considering a move
- **Departures** — residents leaving voluntarily
- **Disaster Deaths** — residents killed in a disaster
- **Employment** — residents assigned to available jobs
- **Shelter Capacity** — residents who can evacuate safely

### 5.2 Home Capacity

A home or apartment can provide a housing value, for example:

```text
Small Home       80 residents
Apartment        240 residents
Dense Housing    500 residents
```

A home should not contribute full capacity until connected to required services.

The effective capacity for a home can be calculated from:

- Water availability
- Power availability
- Road access
- Nearest emergency coverage
- District safety
- Pollution or flood exposure

### 5.3 Population Growth

Population should increase gradually instead of by one large amount after the user advances time.

Example monthly growth formula:

```text
availableCapacity = housingCapacity - currentPopulation
baseGrowth = availableCapacity * 0.08
serviceMultiplier = 0.25 + (cityReadiness / 100)
trustMultiplier = 0.5 + (publicTrust / 100)
newResidents = round(baseGrowth * serviceMultiplier * trustMultiplier)
```

Population growth should require:

- Available housing
- Available jobs
- Clean water
- Reliable power
- Healthcare coverage
- Reasonable disaster safety
- Positive public trust

If a city has homes but no jobs or services, residents should not arrive.

### 5.4 Population Loss

Population loss should be split into visible categories:

- **Evacuated safely** — temporary population displacement
- **Disaster deaths** — permanent loss
- **Emergency departures** — residents leaving after dangerous events
- **Voluntary migration** — residents leaving during prolonged poor conditions
- **Service-related migration** — residents leaving when housing, water, health, or power fails

A disaster report should clearly separate these categories.

Example:

```text
Population Before: 1,240
Safe Evacuations: 280
Disaster Deaths: 18
Post-Disaster Departures: 74
Population Remaining: 868
```

### 5.5 Public Trust

Public trust may range from 0–100.

It increases after:

- Successful disaster preparation
- Fast repairs
- Adequate shelter coverage
- Low casualty outcomes
- Stable essential services
- Visible investment in safety

It decreases after:

- Deaths
- Residents leaving
- Repeated service outages
- Coastal or river neglect
- Slow repairs
- Unsafe planning decisions

Public trust should affect migration, tax income, and unlock progression.

---

## 6. Essential Buildings and Service Coverage

Every building should have a gameplay purpose and a visible area of influence.

### 6.1 Homes

- Add housing capacity
- Increase future tax income
- Need nearby roads and utilities
- Are vulnerable to disasters
- Can be operational, damaged, or destroyed

### 6.2 Hospitals

- Cover a radius around their location
- Improve survival and reduce casualties
- Require power and road access
- Protect nearby homes and shelters

### 6.3 Fire Stations

- Reduce fire and cascading damage
- Improve safety after infrastructure failures
- Cover nearby buildings

### 6.4 Police or Emergency Centers

- Coordinate evacuation
- Improve emergency response
- Reduce panic departures
- Support shelters and hospitals

### 6.5 Shelters

- Temporarily house evacuated residents
- Are required during major disasters
- Have capacity and occupancy
- Improve survival for surrounding homes

### 6.6 Roads

- Connect districts
- Provide access to jobs and services
- Support emergency response
- May be damaged or flooded

### 6.7 Power Plants

- Supply power to the city or affected districts
- Enable water, hospitals, and shelters
- Are vulnerable to earthquakes and floods
- May require fuel or maintenance

### 6.8 Water Tanks and Pump Stations

- Supply drinking water
- Support hospitals and shelters
- Prevent population loss
- May be offline if roads or power fail

### 6.9 Drainage

- Reduce runoff and flood depth
- Work best when connected across low tiles
- Need maintenance and higher capacity in storm-prone districts

### 6.10 Wetlands and Parks

- Absorb floodwater
- Increase green cover
- Improve public trust
- Provide limited surrounding protection

### 6.11 Sea Walls

- Reduce tsunami and storm-surge damage
- Only become useful along coastal districts
- Degrade or collapse if under-invested
- Require a continuous protected shoreline

### 6.12 Quake-Safe Structures

- Reduce earthquake damage
- Protect nearby critical infrastructure
- Are essential in high-seismic districts

---

## 7. Service Coverage Visualization

The player should be able to inspect a building and see:

- A coverage circle or heat shape
- Covered and uncovered tiles
- Population within reach
- Connection status
- Building condition
- Expected disaster vulnerability
- Available capacity

When building mode is active, the game should show:

- Tile cost
- Building income or capacity
- Utility requirements
- Road or water connection state
- District risk level
- Approximate range
- Green placement or red placement warning

No building should feel like an isolated prop. It should clearly affect the world around it.

---

## 8. Resource and Economy System

The prototype currently uses only city credits. This is insufficient for meaningful tradeoffs.

### 8.1 Primary Resources

#### City Funds

Used for:

- District purchases
- Construction
- Repairs
- Emergency response
- Public services

Funds should come from:

- Taxes
- Trade
- Business income
- Disaster grants
- Event rewards

### 8.2 Construction Capacity

Construction capacity represents available workers and equipment.

It can limit:

- Buildings placed per month
- District expansion
- Repair speed
- Simultaneous emergency work

### 8.3 Emergency Supplies

Used for:

- Evacuations
- Medical response
- Temporary housing
- Post-disaster relief

### 8.4 Public Trust

Affects:

- Resident migration
- Tax compliance
- Growth
- Unlock eligibility
- City reputation

### 8.5 Time

Time should be the most important resource.

Before a disaster, a countdown could show:

```text
Monsoon arrives in 12 days
Recommended preparation: 80%
Current preparation: 48%
Estimated affected population: 620
```

The player must choose whether to spend resources now or expand for future growth.

### 8.6 Monthly Income

A proposed formula is:

```text
monthlyIncome = population * 3
                + employedResidents * 2
                + marketCount * 90
                + industryCount * 180
                - maintenanceCost
                - repairCost
```

Income must depend on resident population and active jobs instead of only the number of buildings.

---

## 9. Time Progression

The current 30-day action is not sufficiently strategic. Replace it with a forecast-driven seasonal calendar.

### Suggested Time Structure

- **Day 1–30:** construction and growth
- **Day 31:** monsoon forecast
- **Day 31–45:** preparation period
- **Day 46:** monsoon arrives
- **Day 47–75:** repair and population recovery
- **Day 76:** earthquake forecast
- **Day 76–90:** structural reinforcement period
- **Day 91:** earthquake stress test
- **Day 92–120:** recovery and expansion
- **Day 121:** tsunami warning

A short scenario could contain 3–5 major hazards. A campaign could contain 12–24 months.

The player should not be able to repeatedly advance time without meaningful consequences.

---

## 10. Disaster System

### 10.1 Disaster Forecast

Before every disaster, display:

- Hazard name
- Expected severity
- Arrival date
- Affected districts
- Vulnerable infrastructure
- Population at risk
- Recommended preparation
- Current preparation rating
- Estimated impact range

Forecast accuracy can improve with monitoring infrastructure.

### 10.2 Tile Vulnerability

Each tile should have a calculated vulnerability profile:

- Flood depth
- Seismic vulnerability
- Coastal surge exposure
- Population density
- Utility dependency
- Road access
- Shelter distance
- Hospital distance

The player can switch map views to inspect each vulnerability type.

### 10.3 A Monsoon System

Monsoons should depend on:

- Drainage coverage
- Pump stations
- Wetlands
- Parks
- Coastal walls
- Elevation
- Damaged roads
- Tile location

On impact:

- Show rainfall and water rise
- Flood low-lying tiles progressively
- Flood adjacent roads and buildings
- Disable vulnerable pumps and power systems
- Damage homes by flood depth
- Force residents to shelters
- Destroy or strand buildings with insufficient protection

### 10.4 An Earthquake System

Earthquakes should depend on:

- Building structure quality
- Quake-safe hubs
- Population density
- Critical facility coverage
- District seismic risk
- Building height and condition

On impact:

- Shake the world and camera
- Break roads
- Collapse vulnerable buildings
- Disable hospitals and power
- Produce casualties
- Trigger evacuation movement
- Mark connected infrastructure for repair

### 10.5 A Tsunami System

Tsunami damage should depend on:

- Sea wall continuity
- Wetlands
- Shelters
- Coastal road clearance
- District elevation
- Evacuation time

On impact:

- Show surge movement from the coast
- Flood coastal districts first
- Damage buildings by distance and protection
- Disable water and power
- Activate nearby shelters
- Calculate deaths and departures

### 10.6 Building States

Every building should have:

- **Operational** — no damage
- **Stressed** — reduced efficiency
- **Damaged** — needs repair
- **Destroyed** — no longer functional

Destroyed buildings should leave visible debris or a cleared building lot instead of vanishing instantly.

### 10.7 Casualty Calculation

Use a transparent formula rather than a purely random loss:

```text
risk = hazardSeverity
     + populationDensity
     + buildingVulnerability
     + unprotectedTileExposure
     - shelterCoverage
     - hospitalCoverage
     - roadEvacuationQuality

expectedCasualties = round(populationAtRisk * risk / 1000)
```

The player should be able to see how much each factor contributed. Casualty information should be respectful and clearly distinguished from simple points or a score.

---

## 11. Repair and Recovery

After a disaster:

- Damaged buildings should remain visible.
- Destroyed buildings should create salvage or debris states.
- Repair priority should be selectable.
- Critical services should be repaired first.
- Hospitals, water, power, shelters, and roads should have recovery status.
- Repair costs should be separate from initial construction costs.
- Long-term neglect should reduce public trust.

Example priority panel:

```text
1. Restore power
2. Repair water network
3. Open hospital
4. Clear evacuation roads
5. Repair homes
6. Rebuild destroyed infrastructure
```

Recovery should improve population stability and provide a more meaningful post-disaster objective than simply advancing time.

---

## 12. Economy and Resident Behavior

### 12.1 Resident Status

Resident behavior should not be hidden in a single population number.

Consider resident categories:

- **Healthy and employed**
- **Healthy and unemployed**
- **Sheltered safely**
- **Injured**
- **Evacuated outside the city**
- **Preparing to leave**
- **Departed**

### 12.2 Migration Decisions

Each month, residents can evaluate:

- Jobs
- Housing
- Water
- Power
- Healthcare
- Safety
- Public trust
- Recent disaster experience

A resident should leave if one or more needs remain unmet for too long.

### 12.3 Housing Quality

House types could have different roles:

```text
Small Home: low cost, moderate capacity, low growth
Apartment: high cost, high capacity, service-intensive
Resilient Home: higher cost, lower disaster loss
Emergency Shelter: temporary, not permanent housing
```

A dense city should not be universally better. Dense development must add roads, utilities, hospitals, fire coverage, and escape planning.

---

## 13. Visual and Interface Direction

### 13.1 Existing Strengths

The game already has several valuable foundations:

- Strong title and visual identity
- Three.js world
- Local browser gameplay
- A distinctive resilience HUD
- Building categories
- Disaster tools
- An AI advice panel
- Save/load support
- A pipe puzzle
- A local WebNN/CPU fallback concept

### 13.2 Major UI Improvements

The interface should move from a global dashboard to a combination of:

- District overview
- Selected building panel
- Disaster forecast panel
- Population and migration panel
- Service coverage overlay
- Vulnerability overlay
- Repair queue
- Expansion map

Avoid covering the 3D scene with oversized side panels. The scene should remain the center of attention.

### 13.3 Building Feedback

When a building is placed, show:

- Placed animation
- Cost
- Capacity or coverage
- Required services
- Immediate impact
- Population or resilience change

When a building is damaged:

- Smoke or cracked visual state
- A health bar
- Reduced coverage
- Repair button

When a building is destroyed:

- Debris remains temporarily
- The tile becomes restricted or reconstructable
- Residents leave or become displaced

### 13.4 Map Overlays

Add separate overlays for:

- Flood risk
- Earthquake risk
- Tsunami risk
- Population density
- Road connectivity
- Power coverage
- Water coverage
- Hospital coverage
- Trust
- Economic income

Overlay modes should make strategy understandable instead of requiring the player to inspect every building individually.

---

## 14. 3D Asset Strategy

### 14.1 Apartments

The apartment GLB should represent a standard residential model.

Requirements:

- Low-poly
- Consistent center and ground position
- Around 5,000–15,000 triangles
- One to three PBR materials
- Tile-compatible scale
- No unnecessary internal detail
- Support for cloning and instancing

### 14.2 Hospitals

The hospital GLB should remain a recognizable critical facility.

Requirements:

- Low-poly or moderate detail
- Around 8,000–20,000 triangles
- 1024×1024 or 2048×2048 textures
- Clearly visible entrance
- Red or cultural marker where appropriate
- Consistent base height
- Distinct operational/damaged/destroyed states

### 14.3 Cultural Landmark: Taj Mahal

The Taj Mahal should become a meaningful landmark rather than generic decoration.

Possible gameplay role:

- Heritage district objective
- Tourist attraction
- Population appeal bonus
- Public trust landmark
- Protected heritage structure
- Unique building with high maintenance cost
- Evacuation coordination location

Recommended polycount:

- Stylized landmark: 5,000–10,000 triangles
- Recommended: 10,000–20,000 triangles
- Detailed landmark: 20,000–35,000 triangles

It should not include the entire gardens or surrounding river unless used as a fixed environment model.

### 14.4 Asset Optimization

For all models:

- Export in GLB format
- Merge static meshes where practical
- Remove hidden geometry
- Use compressed textures
- Avoid animation unless needed
- Keep the origin on or below the building base
- Normalize dimensions before placing
- Use model previews in selection panels
- Prefer instancing for repeated homes

---

## 15. AI and Advisory System

The advisor must become more useful and visually connected to the city.

### 15.1 AI Responsibilities

The AI should:

- Identify the highest current risk
- Rank missing or weak services
- Explain affected districts
- Highlight vulnerable tiles
- Suggest 1–3 actions
- Estimate what improvement will occur
- Explain disaster forecast changes
- Use only local data

### 15.2 Recommendations

A strong recommendation should include:

```text
Priority: Flood protection
Reason: 340 residents live in Riverside low tiles.
Risk if ignored: Estimated 8% casualty risk.
Action: Add 2 drains and 1 pump in Riverside.
Estimated improvement: 14 resilience points.
Cost: ₹1,700
```

Do not use vague advice such as “add essential services.”

### 15.3 AI Visualization

When a recommendation is selected:

- Highlight the relevant district
- Show affected tiles
- Preview the proposed building footprint
- Display expected risk reduction
- Provide a confirm or cancel placement state

### 15.4 Optional WebNN Integration

The WebNN NPU path should remain optional. The game must function with:

- NPU acceleration when available
- Local CPU inference or deterministic rules otherwise
- An accurate HUD label indicating the active backend

The AI is not required to replace the simulation; it should explain and rank the simulation’s results.

---

## 16. Campaign and Win/Loss Structure

### 16.1 Campaign Objective

The campaign can span 12–18 months and require:

- Population survival
- District expansion
- Infrastructure investment
- Public trust
- Successful hazard survival
- Economic stability

### 16.2 Win Conditions

The player can win by meeting a balanced set of goals:

- Population remains above 70% of peak population
- Three major hazards are survived
- Core emergency services remain operational
- At least two districts are connected
- Public trust remains at 50 or higher
- City funds remain positive

### 16.3 Loss Conditions

The player loses if:

- Population falls below 100
- More than 40% of residents leave in a single phase
- All hospitals or shelters are destroyed
- The city runs out of funds for too long
- The coastal or flood districts become completely unrecoverable
- Public trust reaches zero

### 16.4 Scoring

A post-campaign score should include:

- Population saved
- Disasters survived
- Infrastructure resilience
- Public trust
- Economic stability
- Reconstruction speed
- Residents departed
- Residents lost
- Land and services preserved

The player should receive a narrative outcome rather than only a numerical grade.

---

## 17. Tutorial

The first 10 minutes should be a guided scenario.

### Tutorial Step 1: Protect the Starter Homes

Task:

- Build a road connection
- Connect water
- Place a power service

Outcome:

- Homes become fully occupied
- Residents arrive
- Income begins

### Tutorial Step 2: Unlock a District

Task:

- Earn enough city funds
- Purchase a nearby district
- Inspect its flood or seismic risk

Outcome:

- The player learns why land choices matter

### Tutorial Step 3: Prepare for a Hazard

Task:

- Read the forecast
- Place drainage or a shelter
- Solve the pipe puzzle

Outcome:

- The first disaster becomes understandable

### Tutorial Step 4: Survive the Disaster

Task:

- Observe tile damage
- Protect residents
- Read the after-action report

Outcome:

- The player sees direct cause and effect

### Tutorial Step 5: Repair and Recover

Task:

- Restore critical services
- Repair homes
- Earn public trust

Outcome:

- Population recovers and the city grows

---

## 18. MVP Feature Scope

The first finished version should include:

- 4 unlockable districts
- 12×12 build map
- 6 major building types
- 30-day or 7-day time stages
- 3 disasters
- Population growth and departures
- Casualty reporting
- District purchase costs
- Damaged and destroyed building states
- Basic repair mechanics
- Essential service coverage
- Monthly tax income
- Public trust
- Clear win/loss conditions
- Save/load support
- Apartment and hospital 3D models
- Local AI recommendations

The MVP should not add every possible city service. A compact, understandable system will feel more complete than a large set of shallow features.

---

## 19. UI Layout Recommendation

A recommended layout is:

- Top bar: city name, day, population, funds, trust
- Left panel: build categories and building cards
- Bottom-center: selected tool and contextual action
- Right panel: district details or selected building details
- Bottom-right: next disaster countdown
- Map center: 3D city and overlays
- Pause/menu: save, settings, objectives, and title screen

The introduction should begin with a city crisis instead of only a cinematic title screen.

Example opening screen:

> **MONSOON WARNING — 12 DAYS**  
> Riverside District has 340 residents, weak drainage, and no shelter.  
> [Enter Command Center]

---

## 20. Honest Development Priorities

The game should not add more decorative assets before its systems are complete.

### Highest priority

1. District purchase and locked land
2. Population capacity and growth
3. Casualties and departures
4. Damaged and destroyed building states
5. Disaster-specific tile damage
6. Visible service coverage
7. Clear repair and recovery loop
8. Win/loss and campaign objectives

### Medium priority

1. Public trust
2. Jobs and employment
3. Resident categories
4. Construction capacity
5. Emergency supplies
6. District-specific risks
7. Animated evacuation and repair

### Lower initial priority

1. Many unique building models
2. Complex citizen simulation
3. Large environmental systems
4. Realistic engineering calculations
5. Photorealistic landmarks

The goal is not merely to place buildings. The goal is to create a city that people choose to join and a government that people trust enough to remain with.

---

## 21. Final Product Statement

AFTERSHOCK should let the player answer one strategic question:

> **How do you grow a city without growing its vulnerability?**

The player should experience:

- Hope when residents arrive
- Tension when a forecast appears
- Pride when preparation works
- Grief when poor decisions cause loss
- Responsibility during reconstruction
- Satisfaction when the city becomes safer and stronger

That emotional and strategic cycle is what will transform the current prototype into a complete and memorable game.
