# System Architecture Design Spec

This document details the software architecture, data pipelines, and algorithmic modules of the **Intelligent Route Planner Using Graph Algorithms**.

---

## 1. System Block Diagram

Below is the conceptual processing block diagram mapping modules from static spatial sources to real-time interactive canvas objects.

```
+--------------------+
|   data/roads.csv   |  <--- Synthetic 5x5 city grid representing road classes
+---------+----------+
          |
          v
+--------------------+
|  src/graph_loader  |  <--- Loader instantiating NetworkX DiGraph matching edges
+---------+----------+
          |
          +-----------------------------+-----------------------------+
          |                             |                             |
          v                             v                             v
+--------------------+        +--------------------+        +--------------------+
|     src/router     |        |  src/multicriteria |        |    src/dynamics    |
| - A* (heuristic)   |        | - Weighted Sum     |        | - Traffic scale    |
| - Dijkstra (time)  |        | - Pareto K-Paths   |        | - Turn penalties   |
+---------+----------+        +---------+----------+        +---------+----------+
          |                             |                             |
          +-----------------------------+-----------------------------+
                                        |
                                        v
                              +--------------------+
                              |    src/app (API)   |  <--- FastAPI REST controllers
                              +---------+----------+
                                        |
                                        v
                              +--------------------+
                              |  frontend/index  |  <--- Multi-modal web layout
                              |   (HTML5 Canvas)   |
                              +--------------------+
```

---

## 2. Data Flow Pipeline

1. **Graph De-serialization**: At boot time, `app.py` triggers `graph_loader.load_graph()`. This parses `data/roads.csv`, generates bounding variables, instantiates a `networkx.DiGraph`, and precomputes `base_sec` (base travel time in seconds) under:
   $$\text{base\_sec} = \frac{\text{distance\_m}}{\text{speed\_kph} \times \frac{1000}{3600}}$$
2. **Dynamic Layer Overlays**: For each computation query (`POST /route`), the FastAPI controller creates a deep-copy of the foundational network. It applies dynamic traffic factor multipliers to congested lines and physically purges deleted elements (roadblocks/closures).
3. **Optimizing Path Engine**: Depending on the requested criteria:
   - **Time**: Implements $A^*$ searching using a spatial Haversine flat-projection bounding heuristic assuming an optimistic upper bound limit of $80\text{ kph}$.
   - **Distance, Money, Eco**: Relies on weighted Dijkstra's optimization with customizable objective weights.
   - **Weighted Multi-Criteria**: Performs multi-criteria optimization overlaying $\alpha$, $\beta$, and $\gamma$ sliders.
   - **Alternatives**: Runs Yen's k-shortest pathway generator, passing options through a vector-based multi-objective Pareto filter.
4. **GeoJSON Serializer**: Translates node identifiers into ordered GIS coordinate arrays (`LineString` format) returned with metrics to the client.
5. **Interactive Render**: The frontend `<canvas>` maps geographic coordinates to fluid browser layout dimensions, utilizing hover sensors, custom vector strokes, and animated dashes to display paths.

---

## 3. Algorithm Complexity Matrix

| Optimization Objective | Target Algorithm | Worst-Case Time Complexity | Space Complexity | Heuristic Admissibility |
| :--- | :--- | :--- | :--- | :--- |
| **Fastest Route** | $A^*$ Search | $\mathcal{O}(E \log V)$ | $\mathcal{O}(V + E)$ | Admissible & Consistent (Haversine @ $80\text{ kph}$) |
| **Shortest Route** | Dijkstra's Path | $\mathcal{O}((V + E) \log V)$ | $\mathcal{O}(V + E)$ | N/A |
| **Lowest Tolls** | Dijkstra's Path | $\mathcal{O}((V + E) \log V)$ | $\mathcal{O}(V + E)$ | N/A |
| **Alternatives (K)** | Yen's Algorithm | $\mathcal{O}(k \cdot V \cdot (E + V \log V))$ | $\mathcal{O}(k \cdot V)$ | N/A |
| **Intersection Turns** | Node-expanded Dijkstra | $\mathcal{O}(E_T \log V_T)$ | $\mathcal{O}(V_T + E_T)$ | Custom directional axis penalty |

---

## 4. Road Network Edge Schema

Each directed edge inside the spatial network contains the following structural key-attributes:

| Field Name | Type | Unit / Range | Core Description |
| :--- | :--- | :--- | :--- |
| `lat_u`, `lon_u` | `float` | Coordinates | Latitude and Longitude coordinates of the starting intersection $u$. |
| `lat_v`, `lon_v` | `float` | Coordinates | Latitude and Longitude coordinates of the terminating intersection $v$. |
| `distance_m` | `float` | Meters | True geospatial distance of the linear road segment. |
| `speed_kph` | `float` | km/h | Declared legal speed limit of the segment (residential = 40, primary = 70). |
| `toll` | `int` | Boolean Proxy | Direct monetary gate indicator ($1$ for toll primary lanes, $0$ otherwise). |
| `one_way` | `int` | Boolean Proxy | Directional constraints indicator ($1$ for strict $u \rightarrow v$ link, $0$ bidirectional). |
| `road_class` | `str` | Enum | Classification tag used as scoring proxy (`residential`, `primary`, `link`). |
| `traffic_factor` | `float` | Multiplier | Dynamic scale multiplier inflating real-time travel times ($1.0$ to $3.0$). |
