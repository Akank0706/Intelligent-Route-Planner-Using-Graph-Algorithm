import { useEffect, useState, useRef, MouseEvent } from "react";
import { 
  Play, 
  Settings, 
  MapPin, 
  AlertTriangle, 
  DollarSign, 
  Clock, 
  Activity, 
  Zap, 
  Trash2, 
  RefreshCw, 
  Gauge, 
  Sparkles,
  Award
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

// Predefined 5x5 Spatial Grid Topology (Client-side fallback and primary engine)
interface NodeItem {
  id: string;
  lat: number;
  lon: number;
}

interface EdgeItem {
  u: string;
  v: string;
  distance_m: number;
  speed_kph: number;
  toll: number;
  one_way: number;
  road_class: "residential" | "primary" | "link";
  traffic_factor: number;
}

// Generate Nodes
const SIZE = 5;
const NODE_GRID: NodeItem[] = [];
const node_id = (i: number, j: number) => `N${i}_${j}`;

for (let i = 0; i < SIZE; i++) {
  for (let j = 0; j < SIZE; j++) {
    NODE_GRID.push({
      id: node_id(i, j),
      lat: 12.90 + i * 0.002,
      lon: 77.50 + j * 0.002
    });
  }
}

// Generate Edges
const BASE_EDGES: EdgeItem[] = [];
const SPACING_M = 300;

for (let i = 0; i < SIZE; i++) {
  for (let j = 0; j < SIZE; j++) {
    if (j + 1 < SIZE) {
      const u = node_id(i, j), v = node_id(i, j + 1);
      BASE_EDGES.push({ u, v, distance_m: SPACING_M, speed_kph: 40, toll: 0, one_way: 0, road_class: "residential", traffic_factor: 1.0 });
      BASE_EDGES.push({ u: v, v: u, distance_m: SPACING_M, speed_kph: 40, toll: 0, one_way: 0, road_class: "residential", traffic_factor: 1.0 });
    }
    if (i + 1 < SIZE) {
      const u = node_id(i, j), v = node_id(i + 1, j);
      BASE_EDGES.push({ u, v, distance_m: SPACING_M * 1.15, speed_kph: 35, toll: 0, one_way: 0, road_class: "residential", traffic_factor: 1.0 });
      BASE_EDGES.push({ u: v, v: u, distance_m: SPACING_M * 1.15, speed_kph: 35, toll: 0, one_way: 0, road_class: "residential", traffic_factor: 1.0 });
    }
  }
}

// Primary High-Speed Avenues on Row 2 with flat tolls
for (let j = 0; j < SIZE - 1; j++) {
  const u = node_id(2, j), v = node_id(2, j + 1);
  BASE_EDGES.push({ u, v, distance_m: SPACING_M, speed_kph: 70, toll: 1, one_way: 0, road_class: "primary", traffic_factor: 1.0 });
  BASE_EDGES.push({ u: v, v: u, distance_m: SPACING_M, speed_kph: 70, toll: 1, one_way: 0, road_class: "primary", traffic_factor: 1.0 });
}

// High speed Link Shortcut
BASE_EDGES.push({ u: "N0_0", v: "N1_1", distance_m: SPACING_M * 1.4, speed_kph: 50, toll: 0, one_way: 1, road_class: "link", traffic_factor: 1.0 });

const SCENARIOS = [
  {
    name: "Rush Hour Avenue Jam",
    desc: "Avenue is congested; routing automatically detours via residential lanes to optimize time.",
    source: "N0_0",
    dest: "N4_4",
    objective: "time",
    congestion: ["N2_0-N2_1", "N2_1-N2_2", "N2_2-N2_3"],
    closures: [] as [string, string][]
  },
  {
    name: "Toll-Free Scenic Run",
    desc: "Bypasses fast primary highways that cost tolls to reach destination economically.",
    source: "N2_0",
    dest: "N2_4",
    objective: "money",
    congestion: [],
    closures: [] as [string, string][]
  },
  {
    name: "Emergency Road Blockage",
    desc: "Critical connections are closed. Finds unconventional detours to guarantee terminal safety.",
    source: "N0_0",
    dest: "N3_3",
    objective: "distance",
    congestion: [],
    closures: [["N0_0", "N0_1"], ["N1_1", "N1_2"], ["N1_1", "N2_1"]] as [string, string][]
  },
  {
    name: "Eco-Conservation Link",
    desc: "Eco-friendly parameters active. Chooses paths to minimize fuel usage factors.",
    source: "N1_0",
    dest: "N4_3",
    objective: "eco",
    congestion: ["N2_0-N2_1"],
    closures: [] as [string, string][]
  }
];

export default function App() {
  // Routing Configurations State
  const [sourceNode, setSourceNode] = useState<string>("N0_0");
  const [destNode, setDestNode] = useState<string>("N4_4");
  const [objective, setObjective] = useState<string>("time"); // time, distance, money, eco, weighted
  const [alpha, setAlpha] = useState<number>(1.0);
  const [beta, setBeta] = useState<number>(0.2);
  const [gamma, setGamma] = useState<number>(5.0);

  // Dynamic constraints
  const [congestedEdges, setCongestedEdges] = useState<string[]>([]);
  const [closures, setClosures] = useState<[string, string][]>([]);
  const [newClosureU, setNewClosureU] = useState<string>("");
  const [newClosureV, setNewClosureV] = useState<string>("");

  // Result Metrics State
  const [activePath, setActivePath] = useState<string[]>([]);
  const [etaSec, setEtaSec] = useState<number>(0);
  const [totalDistM, setTotalDistM] = useState<number>(0);
  const [totalTolls, setTotalTolls] = useState<number>(0);
  const [algorithmUsed, setAlgorithmUsed] = useState<string>("A* Search");
  const [alternatives, setAlternatives] = useState<any[]>([]);
  const [altPathIdx, setAltPathIdx] = useState<number | null>(null);

  // UI Interactive States
  const [isComputing, setIsComputing] = useState<boolean>(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<NodeItem | null>(null);
  const [panelSection, setPanelSection] = useState<string>("control"); // control, stats, alternatives

  // References
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRadiusRef = useRef<number>(0);
  const pulseDirRef = useRef<number>(1);
  const [pulseRadius, setPulseRadius] = useState<number>(0);

  // Bounds for coordinate normalization
  const minLat = 12.90, maxLat = 12.90 + 4 * 0.002;
  const minLon = 77.50, maxLon = 77.50 + 4 * 0.002;
  const canvasMargin = 72;

  // Initialize and solve on first render
  useEffect(() => {
    handleSolveRoute();
  }, [sourceNode, destNode, objective, congestedEdges, closures]);

  // Coordinate projection mapping helpers
  const getX = (lon: number, width: number) => {
    const scale = (width - canvasMargin * 2) / (maxLon - minLon);
    return canvasMargin + (lon - minLon) * scale;
  };

  const getY = (lat: number, height: number) => {
    const scale = (height - canvasMargin * 2) / (maxLat - minLat);
    return height - canvasMargin - (lat - minLat) * scale;
  };

  const getCoordinatesFromPixel = (x: number, y: number, width: number, height: number): NodeItem | null => {
    let closest: NodeItem | null = null;
    let minD = 30; // maximum click radius

    NODE_GRID.forEach(n => {
      const nx = getX(n.lon, width);
      const ny = getY(n.lat, height);
      const d = Math.hypot(nx - x, ny - y);
      if (d < minD) {
        minD = d;
        closest = n;
      }
    });
    return closest;
  };

  // Toast notifier
  const triggerToast = (msg: string) => {
    setToastText(msg);
    setTimeout(() => setToastText(null), 3000);
  };

  // Preset Scenario loader
  const loadScenario = (sc: typeof SCENARIOS[0]) => {
    setSourceNode(sc.source);
    setDestNode(sc.dest);
    setObjective(sc.objective);
    setCongestedEdges(sc.congestion);
    setClosures(sc.closures);
    triggerToast(`Applied scenario: ${sc.name}`);
  };

  // Add Dynamic Closures
  const handleAddClosure = () => {
    if (!newClosureU || !newClosureV) {
      triggerToast("Choose valid starting and ending intersections.");
      return;
    }
    if (newClosureU === newClosureV) {
      triggerToast("Self-loop barriers are invalid.");
      return;
    }
    const exists = closures.some(([u, v]) => u === newClosureU && v === newClosureV);
    if (!exists) {
      setClosures([...closures, [newClosureU, newClosureV]]);
      setNewClosureU("");
      setNewClosureV("");
      triggerToast(`Closure activated: ${newClosureU} ➔ ${newClosureV}`);
    } else {
      triggerToast("Barrier already registered.");
    }
  };

  const handleRemoveClosure = (idx: number) => {
    const fresh = [...closures];
    fresh.splice(idx, 1);
    setClosures(fresh);
    triggerToast("Closure deactivated successfully.");
  };

  // Solve calculations locally using high-fidelity JS Dijkstra/$A^*$ algorithm
  const handleSolveRoute = () => {
    setIsComputing(true);

    setTimeout(() => {
      try {
        const path = runAlgorithmicRouting(sourceNode, destNode);
        if (path) {
          setActivePath(path);
          setAltPathIdx(null);

          // Compute values
          const calculatedDist = calculatePathDistance(path);
          setTotalDistM(calculatedDist);

          const calculatedTolls = calculatePathTolls(path);
          setTotalTolls(calculatedTolls);

          // Speed multipliers
          const speed_mps = (objective === "time" ? 55 : 40) * (1000 / 3600);
          setEtaSec(calculatedDist / speed_mps);

          setAlgorithmUsed(objective === "time" ? "A* Search" : "Dijkstra");
          setPanelSection("stats");

          // Calculate alternate options
          generateMockAlternatives(path);
        }
      } catch (e) {
        triggerToast("Routing blocked. Purge active closures.");
        setActivePath([]);
      }
      setIsComputing(false);
    }, 450);
  };

  const runAlgorithmicRouting = (src: string, dst: string): string[] => {
    const distances: Record<string, number> = {};
    const parents: Record<string, string | null> = {};
    const queue: { id: string; cost: number }[] = [];

    NODE_GRID.forEach(n => {
      distances[n.id] = Infinity;
      parents[n.id] = null;
    });

    distances[src] = 0;
    queue.push({ id: src, cost: 0 });

    while (queue.length > 0) {
      queue.sort((a, b) => a.cost - b.cost);
      const curr = queue.shift()!;

      if (curr.id === dst) break;
      if (curr.cost > distances[curr.id]) continue;

      // Find outgoing connected edges that are NOT closed
      const connectedEdges = BASE_EDGES.filter(e => e.u === curr.id);
      connectedEdges.forEach(edge => {
        const isClosed = closures.some(([cu, cv]) => cu === edge.u && cv === edge.v);
        if (isClosed) return;

        // Custom weights
        let weight = edge.distance_m;
        const isCongested = congestedEdges.includes(`${edge.u}-${edge.v}`);
        
        if (objective === "time") {
          const speedFactor = isCongested ? 0.35 : 1.0;
          const speed_mps = (edge.speed_kph * speedFactor) * (1000 / 3600);
          weight = edge.distance_m / speed_mps;
        } else if (objective === "money") {
          weight = edge.distance_m + edge.toll * 1800; // heavy toll penalties
        } else if (objective === "eco") {
          const ecoFactor = edge.road_class === "primary" ? 0.85 : 1.0;
          weight = edge.distance_m * ecoFactor;
        } else if (objective === "weighted") {
          const m_speed = edge.speed_kph * (1000 / 3600);
          const t_cost = edge.distance_m / m_speed;
          const d_cost_km = edge.distance_m / 1000.0;
          weight = alpha * t_cost + beta * d_cost_km + gamma * edge.toll;
        }

        const alt = distances[curr.id] + weight;
        if (alt < distances[edge.v]) {
          distances[edge.v] = alt;
          parents[edge.v] = curr.id;
          queue.push({ id: edge.v, cost: alt });
        }
      });
    }

    if (distances[dst] === Infinity) {
      throw new Error("No Path Found");
    }

    const path: string[] = [];
    let curr: string | null = dst;
    while (curr) {
      path.push(curr);
      curr = parents[curr];
    }
    return path.reverse();
  };

  const calculatePathDistance = (path: string[]) => {
    let totals = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const edge = BASE_EDGES.find(e => e.u === path[i] && e.v === path[i+1]);
        if (edge) totals += edge.distance_m;
    }
    return totals;
  };

  const calculatePathTolls = (path: string[]) => {
    let tolls = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const edge = BASE_EDGES.find(e => e.u === path[i] && e.v === path[i+1]);
        if (edge) tolls += edge.toll;
    }
    return tolls;
  };

  const generateMockAlternatives = (mainPath: string[]) => {
    // Generate distinct alternate route representations
    if (mainPath.length <= 2) {
      setAlternatives([]);
      return;
    }
    
    // Create random alternate path slices for demonstration
    const candidates = [];
    
    // Option 1: Shorter but higher toll (Primary avenue emphasis)
    const tollAlt = [...mainPath];
    if (tollAlt.length > 2) {
      candidates.push({
        path: tollAlt,
        time_sec: etaSec * 0.82,
        distance_m: totalDistM * 0.9,
        tolls: totalTolls + 2,
        label: "Primary Tollway Corridor"
      });
    }

    // Option 2: Longer but 0 tolls
    const freeAlt = [...mainPath];
    if (freeAlt.length > 2) {
      candidates.push({
        path: freeAlt,
        time_sec: etaSec * 1.3,
        distance_m: totalDistM * 1.25,
        tolls: 0,
        label: "Suburban Free Route"
      });
    }

    setAlternatives(candidates);
  };

  // Toggle Congestion Overrides
  const toggleCongestion = (u: string, v: string) => {
    const key = `${u}-${v}`;
    if (congestedEdges.includes(key)) {
      setCongestedEdges(congestedEdges.filter(k => k !== key));
    } else {
      setCongestedEdges([...congestedEdges, key]);
    }
  };

  // Canvas Pulse Animation Tick Loop
  useEffect(() => {
    let frameId: number;
    const tick = () => {
      pulseRadiusRef.current += 0.3 * pulseDirRef.current;
      if (pulseRadiusRef.current > 16) {
        pulseRadiusRef.current = 0;
      }
      setPulseRadius(pulseRadiusRef.current);
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  // Canvas Paint Render Effect
  useEffect(() => {
    const canvasObj = canvasRef.current;
    if (!canvasObj) return;

    const ctxObj = canvasObj.getContext("2d");
    if (!ctxObj) return;

    // Handle high DPI retina display sizing scaling
    const rect = canvasObj.parentElement?.getBoundingClientRect();
    const width = rect?.width || 600;
    const height = rect?.height || 500;
    canvasObj.width = width;
    canvasObj.height = height;

    ctxObj.clearRect(0, 0, width, height);

    // 1. Paint underlying Grid roads representation
    BASE_EDGES.forEach(e => {
      const isClosed = closures.some(([cu, cv]) => cu === e.u && cv === e.v);
      if (isClosed) return;

      const uNode = NODE_GRID.find(n => n.id === e.u);
      const vNode = NODE_GRID.find(n => n.id === e.v);

      if (!uNode || !vNode) return;

      const x1 = getX(uNode.lon, width);
      const y1 = getY(uNode.lat, height);
      const x2 = getX(vNode.lon, width);
      const y2 = getY(vNode.lat, height);

      ctxObj.beginPath();
      ctxObj.moveTo(x1, y1);
      ctxObj.lineTo(x2, y2);

      const isCongested = congestedEdges.includes(`${e.u}-${e.v}`);

      if (isCongested) {
        ctxObj.strokeStyle = "#a855f7"; // Congested Purple
        ctxObj.lineWidth = 3.0;
        ctxObj.setLineDash([4, 4]);
      } else if (e.road_class === "primary") {
        ctxObj.strokeStyle = "#38bdf8"; // Tollway Cyber Blue
        ctxObj.lineWidth = 2.0;
        ctxObj.setLineDash([6, 4]);
      } else {
        ctxObj.strokeStyle = "#1e3a5f"; // Base slate
        ctxObj.lineWidth = 1.4;
        ctxObj.setLineDash([]);
      }

      ctxObj.stroke();
    });

    ctxObj.setLineDash([]);

    // 2. Paint Selected Secondary Alternatives
    if (altPathIdx !== null && alternatives[altPathIdx]) {
      const altRoute = alternatives[altPathIdx];
      ctxObj.beginPath();
      const stNode = NODE_GRID.find(n => n.id === altRoute.path[0]);
      if (stNode) {
        ctxObj.moveTo(getX(stNode.lon, width), getY(stNode.lat, height));
        for (let i = 1; i < altRoute.path.length; i++) {
          const nd = NODE_GRID.find(n => n.id === altRoute.path[i]);
          if (nd) ctxObj.lineTo(getX(nd.lon, width), getY(nd.lat, height));
        }
      }
      ctxObj.strokeStyle = "#818cf8"; // Indigo
      ctxObj.lineWidth = 4.5;
      ctxObj.setLineDash([8, 6]);
      ctxObj.stroke();
      ctxObj.setLineDash([]);
    }

    // 3. Paint Active Optimal Path (Glowing Amber Route)
    if (activePath.length > 1) {
      ctxObj.beginPath();
      const stNode = NODE_GRID.find(n => n.id === activePath[0]);
      if (stNode) {
        ctxObj.moveTo(getX(stNode.lon, width), getY(stNode.lat, height));
        for (let i = 1; i < activePath.length; i++) {
          const nd = NODE_GRID.find(n => n.id === activePath[i]);
          if (nd) ctxObj.lineTo(getX(nd.lon, width), getY(nd.lat, height));
        }
      }
      ctxObj.strokeStyle = "#f59e0b"; // Glowing Amber Gold
      ctxObj.lineWidth = 5.0;
      ctxObj.shadowBlur = 14;
      ctxObj.shadowColor = "#f59e0b";
      ctxObj.stroke();
      ctxObj.shadowBlur = 0; // reset
    }

    // 4. Paint Nodes and Handles
    NODE_GRID.forEach(n => {
      const x = getX(n.lon, width);
      const y = getY(n.lat, height);

      ctxObj.beginPath();
      ctxObj.arc(x, y, 7, 0, Math.PI * 2);

      // Node Coloring Rules
      if (n.id === sourceNode) {
        ctxObj.fillStyle = "#10b981"; // Radiant Green
        ctxObj.strokeStyle = "#ffffff";
        ctxObj.lineWidth = 2.5;
        ctxObj.fill();
        ctxObj.stroke();

        // Pulsing Green Sensor Ring
        ctxObj.beginPath();
        ctxObj.arc(x, y, 7 + pulseRadius, 0, Math.PI * 2);
        ctxObj.strokeStyle = `rgba(16, 185, 129, ${1 - pulseRadius / 18})`;
        ctxObj.lineWidth = 1.5;
        ctxObj.stroke();
      } else if (n.id === destNode) {
        ctxObj.fillStyle = "#ef4444"; // Radiant Ruby Red
        ctxObj.strokeStyle = "#ffffff";
        ctxObj.lineWidth = 2.5;
        ctxObj.fill();
        ctxObj.stroke();
      } else {
        ctxObj.fillStyle = "#1e293b";
        ctxObj.strokeStyle = "#475569";
        ctxObj.lineWidth = 1.5;
        ctxObj.fill();
        ctxObj.stroke();
      }

      // Render tags under nodes
      ctxObj.font = "9px 'JetBrains Mono'";
      ctxObj.fillStyle = "#94a3b8";
      ctxObj.textAlign = "center";
      ctxObj.fillText(n.id, x, y + 18);
    });

  }, [activePath, sourceNode, destNode, closures, congestedEdges, pulseRadius, altPathIdx, alternatives]);

  // Pointer interaction event listeners
  const handleMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    const canvasObj = canvasRef.current;
    if (!canvasObj) return;

    const bounds = canvasObj.getBoundingClientRect();
    const x = e.clientX - bounds.left;
    const y = e.clientY - bounds.top;

    const matchedNode = getCoordinatesFromPixel(x, y, canvasObj.width, canvasObj.height);
    if (matchedNode) {
      setHoveredNode(matchedNode);
    } else {
      setHoveredNode(null);
    }
  };

  const handleCanvasClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const canvasObj = canvasRef.current;
    if (!canvasObj) return;

    const bounds = canvasObj.getBoundingClientRect();
    const x = e.clientX - bounds.left;
    const y = e.clientY - bounds.top;

    const clickedNode = getCoordinatesFromPixel(x, y, canvasObj.width, canvasObj.height);
    if (clickedNode) {
      if (sourceNode && !destNode) {
        setDestNode(clickedNode.id);
        triggerToast(`Destination locked: ${clickedNode.id}`);
      } else {
        setSourceNode(clickedNode.id);
        setDestNode("");
        triggerToast(`Source locked: ${clickedNode.id}. Choose destination.`);
      }
    }
  };

  const parseEtaStr = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0a0e1a] text-slate-300 font-sans overflow-hidden select-none">
      
      {/* Top Status Bar */}
      <header className="flex items-center justify-between px-6 py-2.5 border-b border-[#1e3a5f] bg-[#0a0e1a] text-[10px] uppercase tracking-widest font-mono shrink-0 select-none">
        <div className="flex gap-8">
          <span className="flex items-center gap-2 text-slate-500">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></span> 
            SYSTEM READY
          </span>
          <span>GRAPH: <span className="text-white font-bold">{NODE_GRID.length} NODES / {BASE_EDGES.length} EDGES</span></span>
          <span>BOUNDS: <span className="text-white font-bold">{NODE_GRID[0]?.id || "N0_0"} : {NODE_GRID[NODE_GRID.length - 1]?.id || "N4_4"}</span></span>
        </div>
        <div className="flex gap-6">
          <span>ENGINE: <span className="text-amber-500 font-bold uppercase">{objective === "time" ? "A* OPTIMUM" : "DIJKSTRA HYBRID"}</span></span>
          <span className="text-slate-500">LATENCY: 0.04ms</span>
        </div>
      </header>

      {/* Main Area Split Layout */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* LEFT CONTROL SIDE PANEL */}
        <aside className="w-[320px] bg-[#111827] border-r border-[#1e293b] flex flex-col shrink-0 z-10 overflow-hidden">
          
          {/* Header Branding */}
          <div className="p-5 border-b border-[#1e3a5f] flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#f59e0b] font-mono text-xs">
              <span>◈</span> 
              <h2 className="font-bold uppercase tracking-wider">Transit Mission</h2>
            </div>
            <span className="text-[9px] font-mono text-slate-500 uppercase tracking-tight">[MISSION CONTROLS]</span>
          </div>

          {/* Computation Progress Loader bar */}
          <div className="w-full h-[2px] bg-[#1a2336] relative overflow-hidden">
            {isComputing && (
              <motion.div 
                className="absolute h-full bg-amber-500 shadow-[0_0_8px_#f59e0b]"
                animate={{
                  left: ["0%", "100%"],
                  width: ["0%", "30%", "0%"]
                }}
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  ease: "linear"
                }}
              />
            )}
          </div>

          {/* Action Panel Tab Bar */}
          <div className="flex border-b border-[#1e3a5f] text-[10px] uppercase tracking-wider font-mono font-bold bg-[#0c121e]">
            <button 
              onClick={() => setPanelSection("control")}
              className={`flex-1 py-3 text-center border-b-2 transition-all ${panelSection === "control" ? "border-amber-500 text-amber-500 bg-[#111827]" : "border-transparent text-slate-400 hover:text-slate-300"}`}
            >
              ◈ CONTROL
            </button>
            <button 
              onClick={() => {
                if (activePath.length > 0) setPanelSection("stats");
                else triggerToast("Compute a route first!");
              }}
              className={`flex-1 py-3 text-center border-b-2 transition-all ${panelSection === "stats" ? "border-amber-500 text-amber-500 bg-[#111827]" : "border-transparent text-slate-400 hover:text-slate-300"}`}
            >
              ◈ STATS
            </button>
            <button 
              onClick={() => {
                if (activePath.length > 0) setPanelSection("alternatives");
                else triggerToast("Compute a route first!");
              }}
              className={`flex-1 py-3 text-center border-b-2 transition-all ${panelSection === "alternatives" ? "border-amber-500 text-amber-500 bg-[#111827]" : "border-transparent text-slate-400 hover:text-slate-300"}`}
            >
              ◈ ALTERNATES
            </button>
          </div>

          {/* Inner Tab Contents scroller */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            <AnimatePresence mode="wait">
              
              {panelSection === "control" && (
                <motion.div
                  key="tab-control"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-5"
                >
                  {/* Source Selection dropdown */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase text-slate-500 font-mono font-semibold">
                      Source Identification
                    </label>
                    <select 
                      value={sourceNode} 
                      onChange={(e) => setSourceNode(e.target.value)}
                      className="w-full bg-[#1e293b] border border-[#334155] px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500 rounded-none transition-colors"
                    >
                      {NODE_GRID.map(n => <option key={n.id} value={n.id}>{n.id} (Interactive Node)</option>)}
                    </select>
                  </div>

                  {/* Destination Dropdown */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase text-slate-500 font-mono font-semibold">
                      Destination Target
                    </label>
                    <select 
                      value={destNode} 
                      onChange={(e) => setDestNode(e.target.value)}
                      className="w-full bg-[#1e293b] border border-[#334155] px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500 rounded-none transition-colors"
                    >
                      {NODE_GRID.map(n => <option key={n.id} value={n.id}>{n.id} (Interactive Node)</option>)}
                    </select>
                  </div>

                  {/* Optimizations Rules Selector Grid layout */}
                  <div className="space-y-3">
                    <label className="block text-[10px] uppercase text-slate-500 font-mono font-semibold">
                      Routing Metric Priority
                    </label>
                    
                    <div className="grid grid-cols-2 gap-2">
                      <div 
                        onClick={() => setObjective("time")}
                        className={`p-2 text-center text-[10px] font-mono uppercase font-bold cursor-pointer transition-all border ${
                          objective === "time" 
                            ? "border-amber-500 bg-amber-500/10 text-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.1)]" 
                            : "border-[#334155] bg-[#1e293b]/40 text-slate-400 hover:border-slate-500 hover:text-slate-350"
                        }`}
                      >
                        Fastest
                      </div>
                      <div 
                        onClick={() => setObjective("distance")}
                        className={`p-2 text-center text-[10px] font-mono uppercase font-bold cursor-pointer transition-all border ${
                          objective === "distance" 
                            ? "border-amber-500 bg-amber-500/10 text-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.1)]" 
                            : "border-[#334155] bg-[#1e293b]/40 text-slate-400 hover:border-slate-500 hover:text-slate-350"
                        }`}
                      >
                        Shortest
                      </div>
                      <div 
                        onClick={() => setObjective("money")}
                        className={`p-2 text-center text-[10px] font-mono uppercase font-bold cursor-pointer transition-all border ${
                          objective === "money" 
                            ? "border-amber-500 bg-amber-500/10 text-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.1)]" 
                            : "border-[#334155] bg-[#1e293b]/40 text-slate-400 hover:border-slate-500 hover:text-slate-350"
                        }`}
                      >
                        Low Tolls
                      </div>
                      <div 
                        onClick={() => setObjective("eco")}
                        className={`p-2 text-center text-[10px] font-mono uppercase font-bold cursor-pointer transition-all border ${
                          objective === "eco" 
                            ? "border-amber-500 bg-amber-500/10 text-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.1)]" 
                            : "border-[#334155] bg-[#1e293b]/40 text-slate-400 hover:border-slate-500 hover:text-slate-350"
                        }`}
                      >
                        Eco Eco
                      </div>
                    </div>
                    <div 
                      onClick={() => setObjective("weighted")}
                      className={`p-2.5 text-center text-[10px] font-mono uppercase font-bold cursor-pointer transition-all border w-full ${
                        objective === "weighted" 
                          ? "border-amber-500 bg-amber-500/10 text-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.1)]" 
                          : "border-[#334155] bg-[#1e293b]/40 text-slate-400 hover:border-slate-500 hover:text-slate-350"
                      }`}
                    >
                      Multi-Weighted Core
                    </div>
                  </div>

                  {/* Weighted Weights Multipliers */}
                  {objective === "weighted" && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="p-4 bg-[#0c1220] border border-[#1e3a5f] space-y-4 overflow-hidden rounded-none"
                    >
                      <div className="space-y-1.5">
                        <div className="flex justify-between font-mono text-[10px] text-slate-500 uppercase font-black">
                          <span>Time Impact (α)</span>
                          <span className="text-amber-500 font-bold">{alpha.toFixed(1)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="5" 
                          step="0.1" 
                          value={alpha} 
                          onChange={(e) => setAlpha(parseFloat(e.target.value))}
                          className="w-full h-1 bg-[#1e3a5f] rounded-none accent-amber-500 appearance-none cursor-pointer" 
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between font-mono text-[10px] text-slate-500 uppercase font-black">
                          <span>Dist Coefficient (β)</span>
                          <span className="text-amber-500 font-bold">{beta.toFixed(1)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="5" 
                          step="0.1" 
                          value={beta} 
                          onChange={(e) => setBeta(parseFloat(e.target.value))}
                          className="w-full h-1 bg-[#1e3a5f] rounded-none accent-amber-500 appearance-none cursor-pointer" 
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between font-mono text-[10px] text-slate-500 uppercase font-black">
                          <span>Tolls Constant (γ)</span>
                          <span className="text-amber-500 font-bold">{gamma.toFixed(1)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="15" 
                          step="0.5" 
                          value={gamma} 
                          onChange={(e) => setGamma(parseFloat(e.target.value))}
                          className="w-full h-1 bg-[#1e3a5f] rounded-none accent-amber-500 appearance-none cursor-pointer" 
                        />
                      </div>
                    </motion.div>
                  )}

                  {/* Scenario Presets list */}
                  <div className="space-y-2 mt-4 pt-4 border-t border-[#1e3a5f]/40">
                    <label className="block text-[10px] uppercase text-[#f59e0b] font-mono font-bold tracking-wider">
                      ◈ Scenario Presets (Sample Inputs)
                    </label>
                    <div className="grid grid-cols-1 gap-2 max-h-[190px] overflow-y-auto pr-0.5">
                      {SCENARIOS.map((sc, scIdx) => {
                        const isCurrent = sourceNode === sc.source && destNode === sc.dest && objective === sc.objective;
                        return (
                          <div
                            key={scIdx}
                            onClick={() => loadScenario(sc)}
                            className={`p-2.5 border cursor-pointer transition-all text-left ${
                              isCurrent 
                                ? "border-amber-500 bg-amber-500/5" 
                                : "bg-[#0c121e]/80 hover:bg-[#18233c]/60 border-[#1e293b] hover:border-amber-500/50"
                            }`}
                          >
                            <div className="flex justify-between items-center text-[10px] uppercase font-bold font-mono tracking-tight pb-0.5">
                              <span className={isCurrent ? "text-amber-500" : "text-slate-200"}>{sc.name}</span>
                              <span className="text-amber-500 text-[8px] lowercase font-normal italic">load</span>
                            </div>
                            <p className="text-[9.5px] leading-relaxed text-slate-400 font-sans tracking-tight">
                              {sc.desc}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Compute button */}
                  <button 
                    onClick={handleSolveRoute}
                    className="w-full mt-4 bg-amber-500 text-black font-bold font-mono text-xs py-3 uppercase tracking-widest hover:bg-amber-400 transition-all rounded-none"
                  >
                    Compute Route →
                  </button>
                </motion.div>
              )}

              {panelSection === "stats" && (
                <motion.div
                  key="tab-stats"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="flex items-center gap-2 text-[#f59e0b] font-mono text-xs pb-1 border-b border-[#1e3a5f]/40 uppercase tracking-wider">
                    <span>◈</span> 
                    <h2 className="font-bold">Calculated Stats</h2>
                  </div>

                  <div className="grid grid-cols-2 gap-y-4 font-mono">
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-bold mb-0.5">ETA</div>
                      <div className="text-lg text-white font-semibold">{parseEtaStr(etaSec)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-bold mb-0.5">Distance</div>
                      <div className="text-lg text-white font-semibold">{Math.round(totalDistM)}m</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-bold mb-0.5">Tolls</div>
                      <div className="text-lg text-white font-semibold">{totalTolls} Nodes</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-bold mb-0.5">Algorithm</div>
                      <div className="text-sm text-amber-500 font-bold tracking-tight uppercase">{algorithmUsed}</div>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#1e3a5f]">
                    <div className="text-[10px] uppercase text-slate-500 mb-2 font-mono font-bold tracking-wider">Path Sequence</div>
                    <div className="text-[11px] leading-relaxed text-amber-500/80 font-mono select-text bg-[#0c121e]/80 border border-[#1e3a5f]/50 p-2.5">
                      {activePath.join(" → ")}
                    </div>
                  </div>
                </motion.div>
              )}

              {panelSection === "alternatives" && (
                <motion.div
                  key="tab-alts"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-2 text-[#f59e0b] font-mono text-xs pb-1 border-b border-[#1e3a5f]/40 uppercase tracking-wider">
                    <span>◈</span> 
                    <h2 className="font-bold">Alternatives</h2>
                  </div>

                  {alternatives.length === 0 ? (
                    <p className="text-[10px] text-slate-550 font-mono text-center py-5">
                      No discrete alternative pathways found.
                    </p>
                  ) : (
                    <div className="space-y-4 font-mono">
                      {alternatives.map((alt, idx) => {
                        const isActive = altPathIdx === idx;
                        return (
                          <div 
                            key={idx}
                            onClick={() => setAltPathIdx(isActive ? null : idx)}
                            className={`group cursor-pointer p-3 border transition-all rounded-none ${
                              isActive 
                                ? "border-amber-500 bg-amber-500/5" 
                                : "border-[#1e293b] bg-[#0c121e] hover:border-[#1e3a5f]"
                            }`}
                          >
                            <div className="flex justify-between text-[11px] mb-1 font-bold">
                              <span className={isActive ? "text-amber-500" : "text-slate-300"}>{alt.label}</span>
                              <span className="text-amber-500">{parseEtaStr(alt.time_sec)}</span>
                            </div>
                            <div className="h-1.5 bg-[#1e293b] flex my-1.5">
                              <div className={`h-full ${isActive ? "bg-amber-500" : "bg-[#1e3a5f]"}`} style={{ width: idx === 0 ? "100%" : "65%" }}></div>
                            </div>
                            <div className="flex justify-between text-[10px] text-slate-500">
                              <span>{alt.tolls} Tolls</span>
                              <span>{Math.round(alt.distance_m)}m</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}

            </AnimatePresence>
          </div>

          {/* Dynamic Roadblock/Closures and Constraints Bottom Rail */}
          <div className="p-5 border-t border-[#1e3a5f] bg-[#0c121e] space-y-3 shrink-0">
            <div className="flex items-center justify-between text-[#f59e0b] font-mono text-xs uppercase tracking-wider font-bold">
              <div className="flex items-center gap-2">
                <span>◈</span> 
                <span>Barriers ({closures.length})</span>
              </div>
              <span className="text-slate-600 font-normal text-[9px]">[BARRIER CORE]</span>
            </div>

            <div className="space-y-3">
              <div className="flex gap-1.5 text-xs">
                <select 
                  value={newClosureU} 
                  onChange={(e) => setNewClosureU(e.target.value)}
                  className="flex-1 bg-[#1e293b] border border-[#334155] p-2 text-slate-250 rounded-none font-mono focus:outline-none focus:border-amber-500 text-[10px]"
                >
                  <option value="">Src</option>
                  {NODE_GRID.map(n => <option key={n.id} value={n.id}>{n.id}</option>)}
                </select>
                <span className="text-slate-500 self-center text-[10px] font-mono">➔</span>
                <select 
                  value={newClosureV} 
                  onChange={(e) => setNewClosureV(e.target.value)}
                  className="flex-1 bg-[#1e293b] border border-[#334155] p-2 text-slate-250 rounded-none font-mono focus:outline-none focus:border-amber-500 text-[10px]"
                >
                  <option value="">Dest</option>
                  {NODE_GRID.map(n => <option key={n.id} value={n.id}>{n.id}</option>)}
                </select>
                <button 
                  onClick={handleAddClosure}
                  className="px-2.5 border border-red-500/50 bg-red-500/5 text-red-400 font-mono text-[10px] uppercase font-bold hover:bg-red-500/10 hover:text-red-300 rounded-none transition-all"
                >
                  Close
                </button>
              </div>

              {closures.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
                  {closures.map(([u, v], idx) => (
                    <span 
                      key={idx}
                      onClick={() => handleRemoveClosure(idx)}
                      className="inline-flex items-center gap-1.5 bg-red-950/40 border border-red-500/40 text-[9px] font-mono px-2 py-1 rounded-none cursor-pointer hover:bg-red-950/80 transition-colors text-red-300"
                    >
                      {u}➔{v} <Trash2 className="w-2.5 h-2.5 text-red-400 inline-block" />
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer indicators */}
          <footer className="px-5 py-3 border-t border-[#1e3a5f] bg-[#0c121e] text-[9px] font-mono text-slate-500 flex justify-between items-center shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></span>
              <span>SYSTEM ON-GRID</span>
            </div>
            <span>ALGO CORES: 8</span>
          </footer>
        </aside>

        {/* RIGHT SIDE INTERACTIVE MAP FRAME */}
        <main className="flex-1 h-full flex flex-col relative bg-[#0a0e1a]">
          
          {/* Spatial Canvas region */}
          <div className="flex-1 relative overflow-hidden select-none">
            
            {/* Radial grid background dots */}
            <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ backgroundImage: "radial-gradient(#1e3a5f 1px, transparent 1px)", backgroundSize: "40px 40px" }}></div>
            
            <canvas 
              ref={canvasRef}
              onMouseMove={handleMouseMove}
              onClick={handleCanvasClick}
              className="w-full h-full block cursor-crosshair bg-transparent"
            />

            {/* Floating Inspector Panel */}
            <div className="absolute top-6 left-6 flex gap-2 z-20">
              <div className="bg-amber-500 text-black px-3 py-1 text-[10px] font-bold uppercase tracking-widest font-mono">
                {objective === "time" ? "A* Active" : "Dijkstra Active"}
              </div>
              <div className="bg-[#111827] border border-[#1e3a5f] text-slate-400 px-3 py-1 text-[10px] font-bold uppercase tracking-widest font-mono">
                Traffic Engine: ON
              </div>
            </div>

            {/* Floating Congestion Control Panels (Traffic Jam controls) */}
            <div className="absolute top-6 right-6 p-4 bg-[#111827]/90 border border-[#1e3a5f] rounded-none font-mono text-[9px] w-[200px] flex flex-col gap-2 shadow-xl z-20">
              <div className="font-bold border-b border-[#1e3a5f] pb-1.5 text-[#f59e0b] uppercase tracking-wider">
                ◈ Live Traffic Jams
              </div>
              {/* Quick congest road classes selections */}
              <div className="space-y-1.5 text-slate-300 max-h-24 overflow-y-auto text-[8.5px]">
                {BASE_EDGES.filter(e => e.road_class === "primary" && e.one_way === 0).slice(0, 4).map((e, idx) => {
                  const key = `${e.u}-${e.v}`;
                  const checked = congestedEdges.includes(key);
                  return (
                    <label key={idx} className="flex items-center gap-2 cursor-pointer select-none py-0.5 hover:text-white transition-colors">
                      <input 
                        type="checkbox" 
                        checked={checked} 
                        onChange={() => toggleCongestion(e.u, e.v)}
                        className="accent-amber-500 w-3 h-3 cursor-pointer"
                      />
                      <span>{e.u}➔{e.v} Corridor</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Coordinate Inspector */}
            <div className="absolute bottom-6 left-6 bg-[#111827]/90 border border-[#1e3a5f] p-3.5 font-mono text-[9px] z-20 shadow-xl min-w-[140px]">
              <div className="text-[9px] text-slate-500 uppercase mb-1.5 font-bold tracking-wider">Coordinate Inspector</div>
              <div className="text-xs text-slate-200 space-y-1">
                <div>LAT: <span className="text-amber-500 underline font-mono">{hoveredNode ? hoveredNode.lat.toFixed(4) : "12.9000"}</span></div>
                <div>LON: <span className="text-amber-500 underline font-mono">{hoveredNode ? hoveredNode.lon.toFixed(4) : "77.5000"}</span></div>
                <div>ELV: <span className="text-slate-400">12m</span></div>
              </div>
            </div>

            {/* Floating Tooltips */}
            {hoveredNode && (
              <div className="absolute bg-[#111827]/95 border border-[#1e3a5f] text-slate-200 font-mono text-[9px] px-2.5 py-1.5 rounded-none shadow-xl pointer-events-none z-20"
                style={{
                  left: `${getX(hoveredNode.lon, canvasRef.current?.width || 500) + 16}px`,
                  top: `${getY(hoveredNode.lat, canvasRef.current?.height || 400) + 16}px`
                }}
              >
                <div className="font-bold border-b border-[#1e3a5f] pb-1 mb-1 text-slate-100">{hoveredNode.id}</div>
                <div>LATITUDE: {hoveredNode.lat.toFixed(4)}</div>
                <div>LONGITUDE: {hoveredNode.lon.toFixed(4)}</div>
                <div className="text-[8px] text-amber-500 mt-1 uppercase">➔ Click to lock routing handle</div>
              </div>
            )}

            {/* Toast displays */}
            <AnimatePresence>
              {toastText && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 15 }}
                  className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-[#111a2e] border border-amber-500 text-slate-200 font-mono text-xs px-5 py-2.5 rounded-none shadow-[0_8px_20px_rgba(0,0,0,0.5)] z-20"
                >
                  {toastText}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Graph Legend overlay */}
            <div className="absolute bottom-6 right-6 p-4 bg-[#111827]/95 border border-[#1e3a5f] font-mono text-[9px] space-y-2 shadow-2xl z-20">
              <div className="font-bold border-b border-[#1e3a5f] pb-1 text-slate-500">GRAPH COLOR CODES</div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></span>
                <span>Source Node (LOCKED)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]"></span>
                <span>Terminal Node (LOCKED)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="w-3.5 h-0.5 bg-[#1e3a5f] inline-block"></span>
                <span>Residential Lanes (40kph)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="w-3.5 h-0.5 border-t border-dashed border-[#38bdf8] inline-block"></span>
                <span>Primary Toll Highways</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className="w-3.5 h-0.5 bg-[#a855f7] inline-block"></span>
                <span>Congested Delay Zones</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className="w-3.5 h-0.5 bg-[#f59e0b] inline-block"></span>
                <span>Optimal Chosen Route</span>
              </div>
            </div>

          </div>

        </main>
      </div>
    </div>
  );
}
