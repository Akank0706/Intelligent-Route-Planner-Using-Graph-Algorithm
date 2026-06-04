#!/usr/bin/env python3
"""
Intelligent Route Planner - Graph Loader
Responsible for loading the spatial CSV grid network into a NetworkX DiGraph
and defining foundational multi-modal edge cost functions.
"""

import os
import csv
import networkx as nx

def load_graph(csv_path=None):
    """
    Loads spatial road infrastructure from a CSV file into a directed Graph (DiGraph).
    Computes static pre-calculation steps such as base travel times in seconds.
    """
    if csv_path is None:
        # Resolve to standard project structure paths
        possible_paths = [
            os.path.join("data", "roads.csv"),
            "roads.csv"
        ]
        for p in possible_paths:
            if os.path.exists(p):
                csv_path = p
                break
        if csv_path is None:
            raise FileNotFoundError("Could not locate roads.csv under 'data/' or current directory.")
            
    G = nx.DiGraph()
    
    with open(csv_path, mode="r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            u, v = row["u"], row["v"]
            
            # Form edge attribute dictionary with descriptive numeric fields
            attrs = {
                "lat_u": float(row["lat_u"]),
                "lon_u": float(row["lon_u"]),
                "lat_v": float(row["lat_v"]),
                "lon_v": float(row["lon_v"]),
                "distance_m": float(row["distance_m"]),
                "speed_kph": float(row["speed_kph"]),
                "toll": int(row["toll"]),
                "one_way": int(row["one_way"]),
                "road_class": row["road_class"],
                "traffic_factor": 1.0  # Default initial modifier
            }
            
            # Compute base travel time: base_sec = distance_m / speed_mps
            speed_mps = attrs["speed_kph"] * (1000.0 / 3600.0)
            attrs["base_sec"] = attrs["distance_m"] / speed_mps
            
            G.add_edge(u, v, **attrs)
            
    return G

# Multi-Modal Cost Function Definitions
def time_cost(e):
    """
    Returns time-cost in seconds considering base travel time inflated by active traffic.
    """
    return e["base_sec"] * e.get("traffic_factor", 1.0)

def distance_cost(e):
    """
    Returns spatial distance in meters.
    """
    return e["distance_m"]

def money_cost(e):
    """
    Returns money cost proxy (individual toll fees / charges).
    """
    return e["toll"]

def eco_cost(e):
    """
    Returns ecological impact helper.
    Primary highway links are smoother, causing 10% less tailpipe emissions
    compared to smaller bumper-to-bumper residential segment starts.
    """
    class_factor = 0.9 if e["road_class"] == "primary" else 1.0
    return time_cost(e) * class_factor

if __name__ == "__main__":
    try:
        graph = load_graph()
        print(f"Graph loaded successfully with {graph.number_of_nodes()} nodes and {graph.number_of_edges()} directed edges.")
        # Inspect sample edge to verify variables loaded correctly
        edge_data = list(graph.edges(data=True))[0]
        print(f"Sample edge {edge_data[0]} -> {edge_data[1]}:")
        for k, v in edge_data[2].items():
            print(f"  {k}: {v}")
    except Exception as err:
        print(f"Error loading graph: {err}")
