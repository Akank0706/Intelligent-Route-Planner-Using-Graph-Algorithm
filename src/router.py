#!/usr/bin/env python3
"""
Intelligent Route Planner - Core Router
Contains Dijkstra's and A* single-criterion graph routing engines with custom heuristics,
pluggable weights, and auxiliary spatial calculations.
"""

import math
import networkx as nx
from graph_loader import time_cost, distance_cost, money_cost, eco_cost

def path_cost(G, path, cost_fn):
    """
    Computes total structural path cost across a list of sequence nodes.
    """
    if not path or len(path) < 2:
        return 0.0
    return sum(cost_fn(G[u][v]) for u, v in zip(path[:-1], path[1:]))

def weight_factory(cost_fn):
    """
    Utility mapping high-level cost functions to NetworkX-compatible edge weights.
    """
    def w(u, v, attrs):
        return cost_fn(attrs)
    return w

def haversine_m(lat1, lon1, lat2, lon2):
    """
    Computes the great-circle spatial distance between two lat/lon pairs on the Earth's sphere.
    Used as an optimistic, admissible heuristic for spatial routing.
    """
    R = 6371000.0  # Earth's radius in meters
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    
    a = (math.sin(dlat / 2.0) ** 2 + 
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2.0) ** 2)
    return 2.0 * R * math.asin(math.sqrt(a))

def astar_heuristic(G, n1, n2):
    """
    Optimistic, admissible bounding estimate in travel seconds between nodes.
    Assumes an incredibly fast, straight-line path speed limit of 80 km/h.
    """
    # Fetch coordinates cleanly for node 1 from any of its outbound edges
    edge_out_1 = list(G.out_edges(n1, data=True))
    if not edge_out_1:
        # Fallback if node has no outbound edges
        lat1, lon1 = 12.90, 77.50
    else:
        lat1, lon1 = edge_out_1[0][2]["lat_u"], edge_out_1[0][2]["lon_u"]

    # Fetch coordinates cleanly for node 2 from any of its outbound edges
    edge_out_2 = list(G.out_edges(n2, data=True))
    if not edge_out_2:
        lat2, lon2 = 12.90, 77.50
    else:
        lat2, lon2 = edge_out_2[0][2]["lat_u"], edge_out_2[0][2]["lon_u"]
        
    distance = haversine_m(lat1, lon1, lat2, lon2)
    best_mps = 80000.0 / 3600.0  # Assumes 80 km/h hyper-speed
    return distance / best_mps

def shortest_path(G, src, dst, objective="time"):
    """
    Routing kernel targeting single-criterion pathing constraints.
    Applies A* if solving for fastest travel times, otherwise standard Dijkstra.
    """
    cost_map = {
        "time": time_cost,
        "distance": distance_cost,
        "money": money_cost,
        "eco": eco_cost
    }
    
    if objective not in cost_map:
        raise ValueError(f"Objective '{objective}' not supported. Choose from {list(cost_map.keys())}")
        
    cfn = cost_map[objective]
    
    if objective == "time":
        # Employ A* algorithm for speed benchmarks using spatial heuristic
        try:
            return nx.astar_path(
                G, src, dst,
                heuristic=lambda n1, n2: astar_heuristic(G, n1, n2),
                weight=weight_factory(cfn)
            )
        except nx.NetworkXNoPath:
            raise nx.NetworkXNoPath(f"No valid path exists between '{src}' and '{dst}' using Fast A*.")
    else:
        # Deploy standard single-objective Dijkstra
        try:
            return nx.shortest_path(
                G, src, dst,
                weight=weight_factory(cfn)
            )
        except nx.NetworkXNoPath:
            raise nx.NetworkXNoPath(f"No valid path exists between '{src}' and '{dst}' using Dijkstra.")

if __name__ == "__main__":
    from graph_loader import load_graph
    try:
        G = load_graph()
        src, dst = "N0_0", "N4_4"
        print(f"Routing from {src} to {dst}:")
        
        path = shortest_path(G, src, dst, "time")
        print(f"  Fastest: {path} | sec={path_cost(G, path, time_cost):.2f}, m={path_cost(G, path, distance_cost):.1f}")
        
        path = shortest_path(G, src, dst, "distance")
        print(f"  Shortest: {path} | sec={path_cost(G, path, time_cost):.2f}, m={path_cost(G, path, distance_cost):.1f}")
    except Exception as err:
        print(f"Error during core routing simulation: {err}")
