# Intelligent Route Planner Using Graph Algorithms

A full-stack, portfolio-grade spatial network routing dashboard utilizing advanced graph algorithms. Designed to model, visualize, and solve multi-criteria route optimization problems on dynamic urban grids.

```
       [N0_0] ------------ (residential) ------------> [N0_1]
         |  \                                            |
         |   \___ (link, one-way shortcut)               |
         |       \                                       v
         v        \--> [N1_1] <--- (residential) ----- [N1_0]
       [N1_0]             |
         |                |
         | (primary toll) v (traffic delays)
         +-----------> [N2_1] === [N2_2] === [N2_3] === [N2_4] 
```

---

## 1. Overview & Objectives

This repository contains a full-stack proof-of-concept for dynamic route execution. It was designed from first principles using **network algorithms (Dijkstra, $A^*$, Yen's lists, Pareto dominances)** to act as an internship demonstration of backend modularity, geometric projections, and performance engineering.

Rather than calling basic black-box APIs, this system constructs, hosts, and solves queries on custom spatial network configurations.

---

## 2. Problem Statement

Modern logistics, ride-sharing, and transit systems require route planning that balances multiple, often conflicting, dimensions:
- **Travel Time (ETA)**: Avoiding traffic gridlock and junction turn delays.
- **Financial Outlay**: Balancing paid highways (tolls) against longer, free routes.
- **Geospatial & Direct Criteria**: Overcoming construction blockages and closures in real-time.

This project delivers a **dynamic constraint solver** that allows real-time network modification and multi-objective optimization, visualized via an interactive, lightweight custom canvas map.

---

## 3. Tech Stack

- **Backend Logic**: Python 3.10+, NetworkX, Uvicorn, FastAPI, Pydantic.
- **Frontend Dashboard**: Vanilla HTML5, CSS Grid (Industrial Navy Theme), Canvas API, Modern ES6 (no-build layout, zero external library overhead).
- **Core Dependencies**:
  - `networkx` for robust adjacency representations.
  - `fastapi` for JSON routing REST endpoints.

---

## 4. DSA Concepts Utilized

| Data Structure / Algorithm | System Location | Big-O Time Complexity | Big-O Space Complexity | Why It Was Chosen |
| :--- | :--- | :--- | :--- | :--- |
| **Directed Adjacency Graph** | Nodes/Edges representation in `DiGraph` | $\mathcal{O}(V + E)$ | $\mathcal{O}(V + E)$ | Represents physical road segments mapping lanes, one-ways, and intersections. |
| **$A^*$ Search Algorithm** | `router.shortest_path("time")` | $\mathcal{O}(E \log V)$ | $\mathcal{O}(V)$ | Accelerates single-source shortest path using geographical coordinates as a heuristic. |
| **Dijkstra's Algorithm** | Single-criterion optimizations (distance, eco) | $\mathcal{O}((V + E) \log V)$ | $\mathcal{O}(V)$ | Guarantees absolute path optimality across non-negative edge weight functions. |
| **Yen's K-Shortest Paths** | `multicriteria.k_shortest_paths` | $\mathcal{O}(k \cdot V(E + V \log V))$ | $\mathcal{O}(k \cdot V)$ | Evaluates alternative paths for the driver beyond the absolute optimum. |
| **Multi-Objective Pareto Filter**| `multicriteria.pareto_routes` | $\mathcal{O}(k^2)$ | $\mathcal{O}(k)$ | Filters out dominated route alternatives to show distinct time-cost-distance tradeoffs. |
| **Priority Queue (Min-Heap)** | `dynamics.route_with_turn_penalties` | $\mathcal{O}(E \log V)$ | $\mathcal{O}(V)$ | Tracks turn-expanded state nodes to penalize changing axis directions. |

---

## 5. Directory Structure

```
intelligent-route-planner/
│
├── .gitignore                  ← Node.js & Python ignore files representation
├── README.md                   ← Master documentation layout
├── requirements.txt            ← Python production manifest
│
├── data/
│   └── roads.csv               ← Pre-generated 5x5 spatial grid entries
│
├── src/
│   ├── data_builder.py         ← Generates synthetic roads.csv data files
│   ├── graph_loader.py         ← Builds DiGraph representations & multi-modal weight formulas
│   ├── router.py               ← Single-criterion Dijkstra and Fast A* estimators
│   ├── multicriteria.py        ← Linear combinations & Pareto-optimal search routines
│   ├── dynamics.py             ← Traffic factor scales and intersection turn penalty checks
│   └── app.py                  ← FastAPI server, routing API endpoints & static directories
│
├── frontend/
│   ├── index.html              ← Full-screen industrial cartographic sidebar panel
│   ├── style.css               ← Dark navy dashboard style coordinates
│   └── app.js                  ← Interactive canvas drawing loops
│
├── outputs/
│   └── .gitkeep                ← Commit safety target
│
└── docs/
    └── architecture.md         ← Full architectural specs & complexity formulas
```

---

## 6. Installation & Execution Guide

### Prerequisite Checklist
Make sure Python 3.10+ and pip are installed on your system.

### Option A: Mac/Linux Command-Line Instructions
```bash
# 1. Clone the repository and navigate to root
cd intelligent-route-planner/

# 2. Spin up a local Python virtual environment
python3 -m venv .venv
source .venv/bin/activate

# 3. Download dependent optimization packages
pip install --upgrade pip
pip install -r requirements.txt

# 4. (Optional) Rebuild the synthetic grid roads file
python3 src/data_builder.py

# 5. Boot up the server
python3 src/app.py
```

### Option B: Windows Command-Line Instructions
```cmd
:: 1. Navigate to directory
cd intelligent-route-planner/

:: 2. Instantiate and initiate virtual environment
python -m venv .venv
.venv\Scripts\activate

:: 3. Pull required assemblies
pip install -r requirements.txt

:: 4. Run the API and static layout
python src/app.py
```

---

## 7. REST API Reference

### 1. `GET /graph`
Fetches structured layout metadata containing geographic latitude/longitude mapping scales for the ui.

* **Response Schema**:
  ```json
  {
    "nodes": [{"id": "N0_0", "lat": 12.9, "lon": 77.5}],
    "edges": [{"u": "N0_0", "v": "N0_1", "distance_m": 300.0, "speed_kph": 40.0}]
  }
  ```

### 2. `POST /route`
Solves a route planning query considering customized constraints and target optimization weights.

* **Payload Example**:
  ```json
  {
    "src": "N0_0",
    "dst": "N4_4",
    "objective": "time",
    "alpha": 1.0,
    "beta": 0.2,
    "gamma": 5.0,
    "traffic_edges": [["N2_0", "N2_1"]],
    "close_edges": [["N1_0", "N1_1"]]
  }
  ```
* **Response Example**:
  ```json
  {
    "path": ["N0_0", "N1_1", "N2_2", "N3_3", "N4_4"],
    "eta_sec": 142.12,
    "total_distance_m": 1280.4,
    "total_tolls": 0,
    "geojson": {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [[77.5, 12.9], [77.502, 12.902]]
      }
    },
    "algorithm": "A*"
  }
  ```

---

## 8. Sample System Console Output

```
Data Builder: roads.csv successfully written to data/roads.csv with 89 roads.
Graph Loader: Graph loaded successfully with 25 nodes and 89 directed edges.
API Server:  Uvicorn server running on http://0.0.0.0:3000 (Press CTRL+C to quit)
```

---

## 9. 6-Day Development & Build Plan

1. **Day 1: Setup & Domain Modeling**: Establish core repository directory structure. Code and test the spatial CSV generation in `data_builder.py`.
2. **Day 2: Graph De-serialization & Base Weights**: Draft `graph_loader.py` to correctly map directed spatial attributes into NetworkX. Implement basic multi-modal weight formulas.
3. **Day 3: Core Route Solver**: Code `router.py` containing spatial Haversine distance computations, $A^*$ search wrappers, and standard Dijkstra routes.
4. **Day 4: Turn Penalties & Multi-Criteria Selection**: Implement turn-expanded graph heapq models in `dynamics.py`. Code Pareto optimization logic inside `multicriteria.py`.
5. **Day 5: Web API & Spatial Canvas Layer**: Wire all FastAPI REST endpoints inside `app.py`. Draft the vanilla CSS and HTML layout frameworks.
6. **Day 6: Interactive Scripting & Testing**: Complete canvas-render mapping logic inside `app.js`. Draft integration test sweeps to verify correct behavior.

---

## 10. DSA Interview Prep (Q&A)

### Q1: Explain your Intelligent Route Planner project.
**Answer**:
"I built a high-performance routing pipeline that models a spatial road grid as a directed, weighted graph to calculate optimal travel paths under multi-objective constraints. Written in Python with FastAPI, the backend hosts algorithms ranging from A* with geographic coordinates estimates to Dijkstra's multi-criteria optimization, a turn-expanded routing heapq, and an alternatives generator using a Pareto multi-objective filter. On the frontend, I engineered a highly performant HTML5 canvas engine that translates geospatial coordinates to layout pixel regions dynamically, providing micro count-up animations, toll and traffic modifiers, and node selection vectors."

### Q2: What exact real-world problem does this project solve?
**Answer**:
"Standard routing projects only model a static distance-metric. Real urban transportation networks require balancing complex, fluid trade-offs. Last-mile services and emergency networks are governed by dynamic constraints—congestions (traffic), road blockages (accidents), intersection turn penalties, and financial fees (tolls). My implementation decouples the physical grid topology from real-time overlay costs, allowing instant re-routing updates that mimic dispatch systems like Uber, Google Maps, or logistics control panels."

### Q3: Which core DSA concepts did you employ, and why?
**Answer**:
"I structured the graph using a directed adjacency list representation (specifically NetworkX's internally optimized hashmap of dicts) due to its $\mathcal{O}(1)$ edge lookup capabilities. For routing, I employed:
1. **$A^*$ Search**: Speeds up path searches using Euclidean coordinate estimates.
2. **Dijkstra's**: Solves edge-weighted multi-criteria linear combinations.
3. **Yen's simple k-shortest paths with vector Pareto filtering**: Produces non-dominated alternative routes.
4. **Custom Min-Heap (heapq)** on a state space $(Cost, CurrentNode, PreviousNode)$: Solves routing puzzles with intersection turn penalties."

### Q4: How is the physical road map modeled in your code database?
**Answer**:
"The infrastructure layout is structured as a directed graph $G = (V, E)$. Vertices ($V$) represent coordinates (street intersections), and directed edges ($E$) model individual lanes. Each edge is classified using attributes mapping real physical dimensions: `distance_m` (spatial span), `speed_kph` (velocity limit), `road_class` (smooth primary roads vs residential roads), `toll` (flat tariff gates), and `one_way` (strict directional travel constraint, ensuring $u \rightarrow v$ is accessible while $v \rightarrow u$ is barred)."

### Q5: Why is A* chosen for the Travel Time (Fastest) objective, and what makes your heuristic admissible?
**Answer**:
"While Dijkstra is robust, it explores a uniform, wide circular frontier. $A^*$ guides the search towards the destination by incorporating an optimistic heuristic estimation $h(n)$. My heuristic measures direct great-circle (Haversine) distance and divides it by an optimistic speed upper-bound ($80\text{ kph}$). Since straight-line travel at high speeds will always be faster or equal to winding grid paths with $40\text{ kph}$ speed limits, our cost estimate is mathematically guaranteed to be *admissible* (it never overestimates time) and *consistent*, preserving the path correctness guarantee."

### Q6: What is the purpose of the priority queue min-heap in Dijkstra's path solver?
**Answer**:
"In Dijkstra's algorithm, we iteratively extract the unvisited node with the smallest tentative cost. A simple array-based structure requires scanning all elements, yielding an $\mathcal{O}(V^2)$ cost. By tracking tentative costs inside a binary Min-Heap, extracting the minimum node is highly efficient at $\mathcal{O}(1)$, while updates take $\mathcal{O}(\log V)$ time. This optimization reduces the computational complexity of the search from quadratic to $\mathcal{O}((V + E) \log V)$, which is critical for dense, real-world road networks."

### Q7: What is an Adjacency List, and why is it preferred over an Adjacency Matrix for GIS map networks?
**Answer**:
"An Adjacency Matrix uses a dense $V \times V$ grid of values, wasting significant memory when connections are sparse. Real road networks are incredibly sparse—most street intersections only connect to three or four adjacent roads, meaning the number of edges $E \approx c \cdot V$. An Adjacency Matrix demands $\mathcal{O}(V^2)$ storage, whereas an Adjacency List only requires $\mathcal{O}(V + E)$ memory. Adjacency lists are highly memory-efficient and perform search updates significantly faster when working with sparse road networks."

### Q8: How did you implement multi-objective route comparisons on this dashboard?
**Answer**:
"I implemented multi-objective comparison via two distinct strategies:
1. **Linear Weighted Combination**: Composes a single scaler edge-cost combining attributes: $W_{composite} = \alpha \times Time + \beta \times Distance + \gamma \times Toll$. Sliders on the UI dynamically scale these coefficients based on user preferences.
2. **Pareto-Optimal Frontier Extraction**: To present distinct alternatives, the backend generates $k$ candidate routes. It applies a Pareto filter that removes any route that is strictly worse in all categories than an alternative. The remaining candidates form a Pareto frontier, representing the optimal tradeoffs between speed, cost, and distance."

### Q9: Describe an algorithmic challenge you faced in this project and how you solved it.
**Answer**:
"Integrating junction coordinates turn-penalties presents an engineering challenge since standard Dijkstra weights are stored strictly on edges. Simply adding costs to nodes causes the algorithm to lose path correctness because costs become state-dependent (e.g. turning left vs going straight depends on where the driver came from). I solved this by expanding the search state space. Instead of routing across node IDs, I routed across states of $(Cost, NodeID, PreviousNodeID)$ using a custom min-heap. This expanded graph structure allowed us to dynamically inject turn penalties whenever there was a change in the coordinate axis direction, while preserving the path-optimality guarantee of Dijkstra's algorithm."

### Q10: How can this design be expanded for production workloads in the future?
**Answer**:
"For larger production-scale networks, standard Dijkstra is too slow. I would scale this architecture by:
1. **Contraction Hierarchies (CH)**: Pre-computes shortcut connections along minor streets to bypass useless nodes during searching.
2. **Transit-Node Routing (TNR)**: Identifies major regional access highways directly, reducing long-range routing queries to trivial O(1) table lookups.
3. **OSMnx integration**: Replaces synthetic CSV records with real-world OpenStreetMap OpenGIS topologies."

---

## 11. Contributing & License

Feel free to open issues and pull requests to adapt this project for further academic studies and labs. Licensed under the MIT License.
