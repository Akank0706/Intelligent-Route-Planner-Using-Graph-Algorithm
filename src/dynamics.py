#!/usr/bin/env python3
"""
Intelligent Route Planner - Dynamic Constraints
Handles live updates to the city grid infrastructure such as dynamic traffic congestion scaling,
temporary road closures, and complex routing with turning penalties using a custom priority queue router.
"""

import heapq
from graph_loader import time_cost

def apply_traffic(G, where=None, factor=1.2):
    """
    Simulates dynamic traffic levels by applying a multiplier factor to matching edges.
    where: function receiving (u, v, attrs) returning boolean, if None applies to all roads.
    """
    if where is None:
        where = lambda u, v, attrs: True
        
    for u, v, attrs in G.edges(data=True):
        if where(u, v, attrs):
            attrs["traffic_factor"] = factor

def close_road(G, edge_uv):
    """
    Simulates live accident/construction closures by clipping the edge from our active memory copy.
    edge_uv: tuple of (u, v) node IDs representing the directed road segment.
    """
    u, v = edge_uv
    if G.has_edge(u, v):
        G.remove_edge(u, v)

def route_with_turn_penalties(G, src, dst, base_cost_fn=time_cost, turn_penalty_sec=10.0):
    """
    Advancing Dijkstra routing kernel that penalizes complex intersection junctions.
    Injects a temporal penalty of turn_penalty_sec whenever changing coordinates/axis directions.
    To track this, states in the priority queue represent (cumulative_cost, current_node, previous_node).
    """
    # Priority Queue elements: (cost, node, prev_node)
    pq = [(0.0, src, None)]
    
    # Track minimum costs to (node, prev_node) pairing to bypass redundant state subtrees
    seen = {}
    parent = {}
    
    while pq:
        c, n, prev = heapq.heappop(pq)
        key = (n, prev)
        
        if key in seen and c >= seen[key]:
            continue
        seen[key] = c
        
        if n == dst:
            # Reconstruct path using back pointers keyed by state (node, prev)
            path = [n]
            cur = (n, prev)
            while cur in parent:
                prev_n, prev_prev = parent[cur]
                path.append(prev_n)
                cur = (prev_n, prev_prev)
            return list(reversed(path))
            
        for _, v, attrs in G.out_edges(n, data=True):
            base = base_cost_fn(attrs)
            turn = 0.0
            
            # Simple spatial turn heuristic:
            # If changing edges from (prev -> n) to (n -> v) and it doesn't share a spatial linear line
            if prev is not None and prev != n:
                # We can approximate turning cost based on naming structure N{row}_{col}.
                # Changing from row-movement to column-movement represents a turn.
                try:
                    # Parse node indices
                    r_p, c_p = map(int, prev.replace("N", "").split("_"))
                    r_n, c_n = map(int, n.replace("N", "").split("_"))
                    r_v, c_v = map(int, v.replace("N", "").split("_"))
                    
                    # Row-movement check
                    prev_axis_is_row = (r_p == r_n)
                    curr_axis_is_row = (r_n == r_v)
                    
                    if prev_axis_is_row != curr_axis_is_row:
                        turn = turn_penalty_sec
                except (ValueError, KeyError, AttributeError):
                    # Fallback to standard constant penalty if node tags do not conform
                    turn = turn_penalty_sec
            
            next_cost = c + base + turn
            next_key = (v, n)
            
            if next_key not in seen or next_cost < seen[next_key]:
                heapq.heappush(pq, (next_cost, v, n))
                parent[(v, n)] = (n, prev)
                
    raise ValueError(f"No possible path exists from '{src}' to '{dst}' under Turn Penalties constraint.")

if __name__ == "__main__":
    from graph_loader import load_graph, time_cost
    try:
        G = load_graph()
        src, dst = "N0_0", "N4_4"
        print("Dynamic Routing Tests:")
        
        # Test 1: Turn Penalties
        path_turn = route_with_turn_penalties(G, src, dst, base_cost_fn=time_cost, turn_penalty_sec=15.0)
        print(f"  Path with Turn Penalties: {' -> '.join(path_turn)}")
        
        # Test 2: Dynamic Traffic updates
        print(f"  Standard edge cost N2_0 -> N2_1 before traffic: {time_cost(G['N2_0']['N2_1'])} sec")
        # Apply heavy peak-hour traffic to N2_0 -> N2_1
        apply_traffic(G, where=lambda u, v, a: u == "N2_0" and v == "N2_1", factor=3.0)
        print(f"  Standard edge cost N2_0 -> N2_1 after 3x traffic multiplier: {time_cost(G['N2_0']['N2_1'])} sec")
    except Exception as err:
        print(f"Error testing dynamics module: {err}")
