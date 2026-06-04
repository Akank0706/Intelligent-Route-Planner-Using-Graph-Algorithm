#!/usr/bin/env python3
"""
Intelligent Route Planner - FastAPI Application Server
Provides high-performance JSON REST endpoints for computing optimal routes,
alternatives, graph layouts, and serves the static cartographic dashboard.
"""

import os
from typing import List, Tuple, Optional
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel

from graph_loader import load_graph, time_cost, distance_cost, money_cost
from router import shortest_path, path_cost
from multicriteria import route_weighted, pareto_routes
from dynamics import apply_traffic, close_road

# Create the application routing layer
app = FastAPI(
    title="Intelligent Route Planner API",
    description="Graph Algorithm Spatial Routing microservice optimizing multi-criteria network traversal.",
    version="1.0.0"
)

# Enable CORS for localhost and previews
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load the base representation of the spatial graph
G = load_graph()

# Request Validation Models
class RouteReq(BaseModel):
    src: str
    dst: str
    objective: str = "time"  # time, distance, money, eco, weighted
    alpha: float = 1.0       # Weight for travel time (weighted routing)
    beta: float = 0.2        # Weight for travel distance (weighted routing)
    gamma: float = 5.0       # Weight for toll fees (weighted routing)
    traffic_edges: List[Tuple[str, str]] = []  # Edges experiencing live delays
    close_edges: List[Tuple[str, str]] = []    # Edges closed temporarily

def path_to_geojson(graph_obj, path):
    """
    Translates a sequence node path into a standard GeoJSON LineString coordinates structure.
    Coordinates come in standard GIS [Longitude, Latitude] schema format.
    """
    coords = []
    for u, v in zip(path[:-1], path[1:]):
        e = graph_obj[u][v]
        coords.append([e["lon_u"], e["lat_u"]])
    # Append destination nodes
    last_edge = graph_obj[path[-2]][path[-1]]
    coords.append([last_edge["lon_v"], last_edge["lat_v"]])
    return {
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": coords
        }
    }

@app.get("/graph")
def get_graph():
    """
    Exposes raw structured details regarding layout nodes and edges
    demanded by the canvas UI overlay layer.
    """
    nodes_data = {}
    edges_list = []
    
    for u, v, d in G.edges(data=True):
        if u not in nodes_data:
            nodes_data[u] = {"id": u, "lat": d["lat_u"], "lon": d["lon_u"]}
        if v not in nodes_data:
            nodes_data[v] = {"id": v, "lat": d["lat_v"], "lon": d["lon_v"]}
            
        edges_list.append({
            "u": u,
            "v": v,
            "distance_m": d["distance_m"],
            "speed_kph": d["speed_kph"],
            "toll": d["toll"],
            "one_way": d["one_way"],
            "road_class": d["road_class"],
            "traffic_factor": d.get("traffic_factor", 1.0)
        })
        
    return {
        "nodes": list(nodes_data.values()),
        "edges": edges_list
    }

@app.post("/route")
def compute_route(req: RouteReq):
    """
    Main controller solving spatial routing queries under customized parameters
    and dynamic network overrides.
    """
    # Create thread-safe working memory copy of base network
    H = G.copy()
    
    # 1. Overlay dynamic roadblocks and congestion updates
    for edge in req.traffic_edges:
        if len(edge) == 2:
            apply_traffic(
                H, 
                where=lambda u, v, a, target=tuple(edge): (u, v) == target, 
                factor=2.0  # Apply a heavy congestive delay multiplier
            )
            
    for edge in req.close_edges:
        if len(edge) == 2:
            try:
                close_road(H, tuple(edge))
            except Exception:
                pass

    # Validate source and destination exist inside current network
    if req.src not in H or req.dst not in H:
        raise HTTPException(
            status_code=400, 
            detail=f"Source '{req.src}' or Destination '{req.dst}' not found in city network."
        )

    try:
        # 2. Select appropriate optimization algorithm
        if req.objective == "weighted":
            path = route_weighted(
                H, req.src, req.dst, 
                a=req.alpha, b=req.beta, c=req.gamma
            )
        else:
            path = shortest_path(H, req.src, req.dst, req.objective)
            
        # 3. Calculate objective summary aggregates
        total_time_sec = path_cost(H, path, time_cost)
        total_dist_m = path_cost(H, path, distance_cost)
        total_tolls = path_cost(H, path, money_cost)
        
        geojson = path_to_geojson(H, path)
        
        return {
            "path": path,
            "eta_sec": round(total_time_sec, 2),
            "total_distance_m": round(total_dist_m, 2),
            "total_tolls": int(total_tolls),
            "geojson": geojson,
            "algorithm": "A*" if req.objective == "time" else "Dijkstra"
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Routing Failed: {str(e)}"
        )

@app.get("/alternatives")
def get_alternatives(src: str, dst: str, k: int = 5):
    """
    Produces Pareto-optimal candidate routes demonstrating performance trade-offs
    across travel times, spatial length, and toll rates.
    """
    if src not in G or dst not in G:
        raise HTTPException(status_code=400, detail="Source/Destination missing from network.")
        
    try:
        pareto = pareto_routes(G, src, dst, k=k)
        results = []
        for path, (t, d, m) in pareto:
            geojson = path_to_geojson(G, path)
            results.append({
                "path": path,
                "time_sec": round(t, 2),
                "distance_m": round(d, 2),
                "tolls": int(m),
                "geojson": geojson
            })
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Setup Static serving rules for vanilla production deployment
frontend_dir = os.path.join(os.getcwd(), "frontend")
if os.path.exists(frontend_dir):
    app.mount("/frontend", StaticFiles(directory=frontend_dir), name="frontend")
    
    @app.get("/")
    def serve_index():
        """Root handler serving the vanilla HTML front-end."""
        return FileResponse(os.path.join(frontend_dir, "index.html"))

if __name__ == "__main__":
    import uvicorn
    # Bind to port 3000 as strictly mandated by container networking protocols
    uvicorn.run("app:app", host="0.0.0.0", port=3000, reload=True)
