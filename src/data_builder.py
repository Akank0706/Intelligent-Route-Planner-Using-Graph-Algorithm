#!/usr/bin/env python3
"""
Intelligent Route Planner - Data Builder
Generates a synthetic 5x5 urban road grid with varying speeds, toll classes,
and directional constraints to simulate diverse routing conditions.
"""

import os
import csv
import math

def write_grid(n=5, spacing_m=300):
    rows = []
    # Node naming lambda: row i, col j
    node_id = lambda i, j: f"N{i}_{j}"
    coords = {}
    
    # Generate coordinates centered roughly around Bangalore (lat/lon match reference)
    for i in range(n):
        for j in range(n):
            lat = 12.90 + i * 0.002
            lon = 77.50 + j * 0.002
            coords[node_id(i, j)] = (lat, lon)
            
    def add(u, v, dist, speed, toll, one_way, cls):
        lat_u, lon_u = coords[u]
        lat_v, lon_v = coords[v]
        rows.append([
            u, v, lat_u, lon_u, lat_v, lon_v, 
            round(dist, 1), speed, toll, one_way, cls
        ])

    # 1. Build standard residential grid edges (bi-directional)
    for i in range(n):
        for j in range(n):
            # Horizontal connections
            if j + 1 < n:
                u, v = node_id(i, j), node_id(i, j + 1)
                add(u, v, spacing_m, 40, 0, 0, "residential")
                add(v, u, spacing_m, 40, 0, 0, "residential")
            # Vertical connections
            if i + 1 < n:
                u, v = node_id(i, j), node_id(i + 1, j)
                add(u, v, spacing_m * 1.15, 35, 0, 0, "residential")
                add(v, u, spacing_m * 1.15, 35, 0, 0, "residential")

    # 2. Add high-speed primary avenue on row 2 with an active Toll
    # This represents a toll-paying fast route. Speed = 70 kph, Toll = 1
    for j in range(n - 1):
        u, v = node_id(2, j), node_id(2, j + 1)
        # Modify existing horizontal edges at row 2 or overwrite them
        # In a real DiGraph, adding duplicate edges with different attributes will overwrite or load.
        # Let's add them specifically as "primary" road class with higher speed & tolls
        add(u, v, spacing_m, 70, 1, 0, "primary")
        add(v, u, spacing_m, 70, 1, 0, "primary")

    # 3. Add a high-speed one-way shortcut (diagonal link from N0_0 to N1_1)
    # Speed = 50 kph, no toll, one_way = 1
    add(node_id(0, 0), node_id(1, 1), spacing_m * 1.4, 50, 0, 1, "link")

    # Ensure output directory exists
    os.makedirs("data", exist_ok=True)
    csv_path = os.path.join("data", "roads.csv")
    
    with open(csv_path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow([
            "u", "v", "lat_u", "lon_u", "lat_v", "lon_v", 
            "distance_m", "speed_kph", "toll", "one_way", "road_class"
        ])
        w.writerows(rows)
    print(f"roads.csv successfully written to {csv_path} with {len(rows)} roads.")

if __name__ == "__main__":
    write_grid()
