#!/usr/bin/env python3
"""
Intelligent Route Planner - Multi-Criteria Router
Implements advanced routing algorithms for multi-objective optimization:
linear weighted combination of costs, and Pareto-optimal route selection from k-shortest lists.
"""

import networkx as nx
from graph_loader import time_cost, distance_cost, money_cost

def weighted_cost(attrs, a=1.0, b=0.2, c=5.0):
    """
    Computes direct weighted sum cost.
    a -> time weight (sec)
    b -> distance weight (converted to kilometers, i.e., distance_m / 1000.0)
    c -> monetary weight (toll counts / charges)
    """
    return (
        a * time_cost(attrs) +
        b * (distance_cost(attrs) / 1000.0) +
        c * money_cost(attrs)
    )

def route_weighted(G, src, dst, a=1.0, b=0.2, c=5.0):
    """
    Computes single unified path minimizing the multi-criteria composite weight.
    """
    w_fn = lambda u, v, attrs: weighted_cost(attrs, a, b, c)
    try:
        return nx.shortest_path(G, src, dst, weight=w_fn)
    except nx.NetworkXNoPath:
        raise nx.NetworkXNoPath(f"No valid composite path exists from '{src}' to '{dst}'.")

def k_shortest_paths(G, src, dst, k=5, weight_fn=None):
    """
    Generates k-shortest simple pathways from source to destination.
    Utilizes NetworkX's shortest_simple_paths (Yen's algorithm implementation).
    """
    if weight_fn is None:
        weight_fn = lambda u, v, attrs: time_cost(attrs)
        
    try:
        generator = nx.shortest_simple_paths(G, src, dst, weight=weight_fn)
        paths = []
        for i, path in enumerate(generator):
            if i >= k:
                break
            paths.append(path)
        return paths
    except nx.NetworkXNoPath:
        return []

def pareto_routes(G, src, dst, k=8):
    """
    Computes Pareto-optimal pathways from k candidate simple paths.
    Evaluates components under vector (time, distance, tolls).
    A route is dominated if there's another route that is strictly better in at least one aspect,
    and equal or better in all other aspects.
    """
    # Expose candidates optimizing heavily on traffic time metric
    cand_weight = lambda u, v, attrs: time_cost(attrs)
    candidates = k_shortest_paths(G, src, dst, k=k, weight_fn=cand_weight)
    
    scored = []
    for path in candidates:
        t = sum(time_cost(G[u][v]) for u, v in zip(path[:-1], path[1:]))
        d = sum(distance_cost(G[u][v]) for u, v in zip(path[:-1], path[1:]))
        m = sum(money_cost(G[u][v]) for u, v in zip(path[:-1], path[1:]))
        scored.append((path, (t, d, m)))
        
    pareto = []
    for p, vec in scored:
        dominated = False
        for q, vecq in scored:
            if q == p:
                continue
            # Check if vecq strictly dominates vec:
            # vecq is at least as good in all (i.e. vecq[i] <= vec[i])
            # AND vecq is strictly better in at least one (i.e. vecq[i] < vec[i])
            as_good = all(vq <= v for vq, v in zip(vecq, vec))
            strictly_better = any(vq < v for vq, v in zip(vecq, vec))
            
            if as_good and strictly_better:
                dominated = True
                break
        
        if not dominated:
            pareto.append((p, vec))
            
    return pareto

if __name__ == "__main__":
    from graph_loader import load_graph
    try:
        G = load_graph()
        src, dst = "N0_0", "N4_4"
        print(f"Pareto analysis on paths from {src} to {dst}:")
        
        routes = pareto_routes(G, src, dst, k=10)
        for i, (path, metrics) in enumerate(routes):
            t, d, m = metrics
            print(f"  Pareto-optimal Alternative #{i+1}:")
            print(f"    Path: {' -> '.join(path)}")
            print(f"    Time: {t:.2f} sec | Distance: {d:.1f} m | Tolls: {int(m)}")
    except Exception as err:
        print(f"Error executing multi-criteria routing: {err}")
