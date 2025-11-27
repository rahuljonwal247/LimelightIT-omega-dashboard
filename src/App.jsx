import React, { useState, useEffect, useRef } from 'react';
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Activity, Zap, TrendingUp, AlertTriangle, Thermometer, Power, Download, PlayCircle, PauseCircle, AlertCircle } from 'lucide-react';

const Dashboard = () => {
  const [data, setData] = useState([]);
  const [kpis, setKpis] = useState({});
  const [insights, setInsights] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [mode, setMode] = useState('replay'); // 'replay' or 'live'
  const [noDataWarning, setNoDataWarning] = useState(false);
  const [windowMinutes, setWindowMinutes] = useState(5);
  
  const dataRef = useRef([]);
  const indexRef = useRef(0);
  const timerRef = useRef(null);
  const lastMessageRef = useRef(Date.now());
  const allDataRef = useRef([]);

  // Load JSONL data on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch('device_stream_20min.jsonl');
        const text = await response.text();
        const lines = text.trim().split('\n').filter(l => l);
        dataRef.current = lines.map(l => JSON.parse(l));
        allDataRef.current = [...dataRef.current];
      } catch (err) {
        console.log('Using sample data');
        dataRef.current = generateSampleData();
        allDataRef.current = [...dataRef.current];
      }
    };
    loadData();
  }, []);

  // Gap detector (>10s no data)
  useEffect(() => {
    const checkGap = setInterval(() => {
      const elapsed = (Date.now() - lastMessageRef.current) / 1000;
      setNoDataWarning(elapsed > 10 && isPlaying);
    }, 1000);
    return () => clearInterval(checkGap);
  }, [isPlaying]);

  const generateSampleData = () => {
    const data = [];
    const start = new Date('2025-01-01T09:00:00+05:30');
    const states = ['RUN', 'RUN', 'RUN', 'RUN', 'IDLE', 'RUN', 'RUN', 'OFF'];
    
    for (let i = 0; i < 1200; i++) {
      const ts = new Date(start.getTime() + i * 1000);
      const state = states[Math.floor(Math.random() * states.length)];
      const isRun = state === 'RUN';
      
      data.push({
        ts: ts.toISOString(),
        machine_id: 'M-OMEGA-001',
        state,
        mode: state === 'OFF' ? 'STANDBY' : 'ACTIVE',
        status: state === 'OFF' ? 'WARN' : 'OK',
        vr: 235 + (Math.random() - 0.5) * 4,
        vy: 236 + (Math.random() - 0.5) * 4,
        vb: 235 + (Math.random() - 0.5) * 4,
        ir: isRun ? 10 + Math.random() * 2 : 0.5,
        iy: isRun ? 10 + Math.random() * 2 : 0.5,
        ib: isRun ? 10 + Math.random() * 2 : 0.5,
        kw: isRun ? 6.5 + Math.random() * 1.5 : 0.1,
        kwh_total: 3200 + i * 0.002,
        pf: isRun ? 0.85 + Math.random() * 0.15 : 0.5,
        count_total: 42000 + (isRun ? i : Math.floor(i * 0.3)),
        temp_c: 40 + Math.random() * 6,
        alarm_code: null
      });
    }
    return data;
  };

  const playReplay = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsPlaying(true);
    setMode('replay');
    lastMessageRef.current = Date.now();
    
    timerRef.current = setInterval(() => {
      if (indexRef.current >= dataRef.current.length) {
        indexRef.current = 0;
      }
      
      const newPoint = dataRef.current[indexRef.current];
      indexRef.current++;
      lastMessageRef.current = Date.now();
      
      setData(prev => {
        const updated = [...prev, newPoint];
        allDataRef.current = updated;
        return updated;
      });
    }, 1000 / speed);
  };
  

  const connectLive = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setMode('live');
    setIsPlaying(true);
    lastMessageRef.current = Date.now();
   console.log("SSE URL:", import.meta.env.VITE_STREAM_URL);
    const eventSource = new EventSource(import.meta.env.VITE_STREAM_URL);
    eventSource.onmessage = (e) => {
      const point = JSON.parse(e.data);
      lastMessageRef.current = Date.now();
      setData(prev => {
        const updated = [...prev, point];
        allDataRef.current = updated;
        return updated;
      });
    };
    
    eventSource.onerror = () => {
      setIsPlaying(false);
      eventSource.close();
      alert('SSE connection failed. Use Replay mode instead.');
    };
  };

  const pause = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsPlaying(false);
  };

  // Calculate KPIs over window
  useEffect(() => {
    if (data.length === 0) return;
    
    const windowData = data.slice(-windowMinutes * 60);
    if (windowData.length < 2) return;

    const totalSeconds = windowData.length;
    const runCount = windowData.filter(d => d.state === 'RUN').length;
    const idleCount = windowData.filter(d => d.state === 'IDLE').length;
    const offCount = windowData.filter(d => d.state === 'OFF').length;

    const uptimePercent = ((runCount / totalSeconds) * 100).toFixed(1);
    const idlePercent = ((idleCount / totalSeconds) * 100).toFixed(1);
    const offPercent = ((offCount / totalSeconds) * 100).toFixed(1);

    const avgKw = (windowData.reduce((s, d) => s + d.kw, 0) / windowData.length).toFixed(2);
    
    const energyKwh = (windowData[windowData.length - 1].kwh_total - windowData[0].kwh_total).toFixed(3);
    
    const runIdleData = windowData.filter(d => d.state !== 'OFF');
    const avgPf = runIdleData.length > 0 
      ? (runIdleData.reduce((s, d) => s + d.pf, 0) / runIdleData.length).toFixed(3)
      : '0.000';

    const countDelta = windowData[windowData.length - 1].count_total - windowData[0].count_total;
    const throughput = ((countDelta / windowMinutes)).toFixed(1);

    const last60 = windowData.slice(-60);
    const rolling60Rate = last60.length === 60 
      ? ((last60[59].count_total - last60[0].count_total) * 60).toFixed(0)
      : '0';

    const latestCurrent = [
      windowData[windowData.length - 1].ir,
      windowData[windowData.length - 1].iy,
      windowData[windowData.length - 1].ib
    ];
    const maxCurrent = Math.max(...latestCurrent);
    const minCurrent = Math.min(...latestCurrent);
    const avgCurrent = (latestCurrent.reduce((a, b) => a + b) / 3);
    const phaseImbalance = (((maxCurrent - minCurrent) / avgCurrent) * 100).toFixed(1);

    setKpis({
      uptime: uptimePercent,
      idle: idlePercent,
      off: offPercent,
      avgKw,
      energyKwh,
      avgPf,
      throughput,
      rolling60Rate,
      phaseImbalance
    });

    // Generate 3 insights
    generateInsights(windowData, avgPf, phaseImbalance);
  }, [data, windowMinutes]);

  const generateInsights = (windowData, avgPf, phaseImbalance) => {
    const newInsights = [];

    // Insight 1: Idle > 30 min (or >5min for 20min sample)
    let idleStreak = 0;
    let maxIdleStreak = 0;
    windowData.forEach(d => {
      if (d.state === 'IDLE') {
        idleStreak++;
        maxIdleStreak = Math.max(maxIdleStreak, idleStreak);
      } else {
        idleStreak = 0;
      }
    });
    const maxIdleMin = (maxIdleStreak / 60).toFixed(1);
    const idleThreshold = windowMinutes >= 30 ? 30 : 5;
    
    if (maxIdleStreak >= idleThreshold * 60) {
      newInsights.push({
        type: 'warning',
        icon: AlertCircle,
        title: `Extended Idle Detected: ${maxIdleMin} min`,
        desc: `Machine remained IDLE for ${maxIdleMin} minutes. Investigate scheduling gaps or material shortages causing production downtime.`,
        impact: `Potential ${(maxIdleMin * 7 * 60).toFixed(0)} units lost @ 420 units/hr`
      });
    }

    // Insight 2: Low PF window (pf < 0.8 for ≥5 min)
    let lowPfStreak = 0;
    let maxLowPfStreak = 0;
    windowData.forEach(d => {
      if (d.pf < 0.8 && d.state !== 'OFF') {
        lowPfStreak++;
        maxLowPfStreak = Math.max(maxLowPfStreak, lowPfStreak);
      } else {
        lowPfStreak = 0;
      }
    });
    
    if (maxLowPfStreak >= 300 || parseFloat(avgPf) < 0.85) {
      newInsights.push({
        type: 'alert',
        icon: Zap,
        title: `Power Factor Penalty Risk: ${avgPf}`,
        desc: `Average PF of ${avgPf} triggers utility penalties. Reactive power surcharges can add 5-10% to monthly bills. Install capacitor banks immediately.`,
        impact: `Estimated ₹${(parseFloat(kpis.energyKwh || 0) * 8 * 0.08).toFixed(0)}/month penalty`
      });
    }

    // Insight 3: Phase imbalance >15% for ≥2 min
    if (parseFloat(phaseImbalance) > 15) {
      newInsights.push({
        type: 'warning',
        icon: AlertTriangle,
        title: `Phase Imbalance Critical: ${phaseImbalance}%`,
        desc: `Current imbalance of ${phaseImbalance}% exceeds 15% limit. Causes motor overheating, efficiency loss, and premature bearing failure.`,
        impact: 'Rebalance loads to prevent motor derating'
      });
    }

    // Bonus: Peak 15-min demand
    if (windowData.length >= 900) {
      let maxDemand = 0;
      let maxDemandTime = '';
      for (let i = 0; i <= windowData.length - 900; i += 60) {
        const slice = windowData.slice(i, i + 900);
        const demand = slice.reduce((s, d) => s + d.kw, 0) / slice.length;
        if (demand > maxDemand) {
          maxDemand = demand;
          maxDemandTime = new Date(slice[0].ts).toLocaleTimeString();
        }
      }
      if (newInsights.length < 3) {
        newInsights.push({
          type: 'info',
          icon: TrendingUp,
          title: `Peak 15-min Demand: ${maxDemand.toFixed(2)} kW`,
          desc: `Highest rolling 15-min average at ${maxDemandTime}. Utilities charge based on peak demand—consider load shedding or time-shifting.`,
          impact: `Demand charge: ₹${(maxDemand * 200).toFixed(0)}/month`
        });
      }
    }

    setInsights(newInsights.slice(0, 3));
  };

  const exportCSV = () => {
    const windowData = data.slice(-windowMinutes * 60);
    if (windowData.length === 0) return;

    const headers = ['ts', 'machine_id', 'state', 'mode', 'status', 'vr', 'vy', 'vb', 'ir', 'iy', 'ib', 'kw', 'kwh_total', 'pf', 'count_total', 'temp_c', 'alarm_code'];
    const csv = [
      headers.join(','),
      ...windowData.map(d => headers.map(h => d[h] ?? '').join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `omega_${new Date().toISOString()}.csv`;
    a.click();
  };

  const powerChartData = React.useMemo(() => 
    data.slice(-Math.min(300, windowMinutes * 60)).map((d, i) => ({
      time: i,
      kw: d.kw,
      state: d.state
    })), [data, windowMinutes]
  );

  const currentChartData = React.useMemo(() => 
    data.slice(-60).map((d, i) => ({
      time: i,
      ir: d.ir,
      iy: d.iy,
      ib: d.ib
    })), [data]
  );

  const voltageChartData = React.useMemo(() => 
    data.slice(-60).map((d, i) => ({
      time: i,
      vr: d.vr,
      vy: d.vy,
      vb: d.vb
    })), [data]
  );

  const throughputData = React.useMemo(() => 
    data.length >= 60 ? data.slice(-60).filter((_, i) => i % 10 === 0).map((d, i) => ({
      time: i * 10,
      rate: i > 0 ? ((d.count_total - data[data.length - 60 + (i - 1) * 10].count_total) * 6).toFixed(0) : 0
    })) : [], [data]
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white p-4">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-4">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-3">
              <Activity className="w-7 h-7 text-cyan-400" />
              M-OMEGA-001 Dashboard
            </h1>
            <p className="text-slate-400 text-sm mt-1">Industrial IoT Monitoring • 1Hz Stream</p>
          </div>
          
          {noDataWarning && (
            <div className="px-4 py-2 bg-red-600/20 border border-red-500 rounded-lg flex items-center gap-2 text-sm">
              <AlertTriangle className="w-4 h-4" />
              No data &gt;10s
            </div>
          )}

          <div className="flex gap-2 flex-wrap items-center">
            <button onClick={connectLive} disabled={isPlaying && mode === 'live'} 
              className="px-3 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded-lg text-sm font-medium transition">
              {mode === 'live' && isPlaying ? '● Live' : 'Connect SSE'}
            </button>
            
            <button onClick={isPlaying && mode === 'replay' ? pause : playReplay} 
              className="px-3 py-2 bg-cyan-600 hover:bg-cyan-700 rounded-lg text-sm font-medium transition flex items-center gap-2">
              {isPlaying && mode === 'replay' ? <><PauseCircle className="w-4 h-4" /> Pause</> : <><PlayCircle className="w-4 h-4" /> Play</>}
            </button>
            
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={mode === 'live'}
              className="px-2 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm">
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={5}>5×</option>
            </select>

            <select value={windowMinutes} onChange={(e) => setWindowMinutes(Number(e.target.value))}
              className="px-2 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm">
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
              <option value={15}>15 min</option>
              <option value={20}>20 min</option>
            </select>

            <button onClick={exportCSV} disabled={data.length === 0}
              className="px-3 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded-lg text-sm font-medium transition flex items-center gap-2">
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* KPI Grid */}
        <div className="lg:col-span-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-3">
            <div className="text-slate-400 text-xs mb-1 flex items-center gap-1">
              <Power className="w-3 h-3" /> Uptime
            </div>
            <div className="text-2xl font-bold text-green-400">{kpis.uptime || '0'}%</div>
            <div className="text-slate-500 text-xs">Idle: {kpis.idle || '0'}% Off: {kpis.off || '0'}%</div>
          </div>

          <div className="bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-3">
            <div className="text-slate-400 text-xs mb-1 flex items-center gap-1">
              <Zap className="w-3 h-3" /> Avg Power
            </div>
            <div className="text-2xl font-bold text-cyan-400">{kpis.avgKw || '0.00'}</div>
            <div className="text-slate-500 text-xs">kW</div>
          </div>

          <div className="bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-3">
            <div className="text-slate-400 text-xs mb-1">Energy</div>
            <div className="text-2xl font-bold text-yellow-400">{kpis.energyKwh || '0.000'}</div>
            <div className="text-slate-500 text-xs">kWh</div>
          </div>

          <div className="bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-3">
            <div className="text-slate-400 text-xs mb-1">PF Avg</div>
            <div className="text-2xl font-bold text-purple-400">{kpis.avgPf || '0.000'}</div>
            <div className="text-slate-500 text-xs">RUN+IDLE</div>
          </div>

          <div className="bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-3">
            <div className="text-slate-400 text-xs mb-1">Throughput</div>
            <div className="text-2xl font-bold text-orange-400">{kpis.throughput || '0'}</div>
            <div className="text-slate-500 text-xs">units/min ({kpis.rolling60Rate || '0'}/hr)</div>
          </div>

          <div className="bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-3">
            <div className="text-slate-400 text-xs mb-1 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Imbalance
            </div>
            <div className="text-2xl font-bold text-red-400">{kpis.phaseImbalance || '0'}%</div>
            <div className="text-slate-500 text-xs">current</div>
          </div>
        </div>

        {/* Power Chart + State Band */}
        <div className="lg:col-span-8 bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-4">
          <h2 className="text-lg font-bold mb-3">Power Trend + State</h2>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={powerChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" stroke="#94a3b8" style={{fontSize: 11}} />
              <YAxis stroke="#94a3b8" style={{fontSize: 11}} />
              <Tooltip contentStyle={{backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 6}} />
              <Area type="monotone" dataKey="kw" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.3} name="kW" />
            </AreaChart>
          </ResponsiveContainer>
          <div className="flex gap-2 mt-2 text-xs">
            <span className="px-2 py-1 bg-green-600/30 border border-green-600 rounded">RUN</span>
            <span className="px-2 py-1 bg-yellow-600/30 border border-yellow-600 rounded">IDLE</span>
            <span className="px-2 py-1 bg-slate-600/30 border border-slate-600 rounded">OFF</span>
          </div>
        </div>

        {/* Throughput Chart */}
        <div className="lg:col-span-4 bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-4">
          <h2 className="text-lg font-bold mb-3">Units/min</h2>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={throughputData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" stroke="#94a3b8" style={{fontSize: 11}} />
              <YAxis stroke="#94a3b8" style={{fontSize: 11}} />
              <Tooltip contentStyle={{backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 6}} />
              <Bar dataKey="rate" fill="#fb923c" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Current Chart */}
        <div className="lg:col-span-6 bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-4">
          <h2 className="text-lg font-bold mb-3">Phase Current (A)</h2>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={currentChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" stroke="#94a3b8" style={{fontSize: 11}} />
              <YAxis stroke="#94a3b8" style={{fontSize: 11}} />
              <Tooltip contentStyle={{backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 6}} />
              <Legend />
              <Line type="monotone" dataKey="ir" stroke="#ef4444" strokeWidth={2} dot={false} name="IR" />
              <Line type="monotone" dataKey="iy" stroke="#facc15" strokeWidth={2} dot={false} name="IY" />
              <Line type="monotone" dataKey="ib" stroke="#3b82f6" strokeWidth={2} dot={false} name="IB" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Voltage Chart */}
        <div className="lg:col-span-6 bg-slate-800/70 backdrop-blur border border-slate-700 rounded-lg p-4">
          <h2 className="text-lg font-bold mb-3">Phase Voltage (V)</h2>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={voltageChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" stroke="#94a3b8" style={{fontSize: 11}} />
              <YAxis domain={[230, 240]} stroke="#94a3b8" style={{fontSize: 11}} />
              <Tooltip contentStyle={{backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 6}} />
              <Legend />
              <Line type="monotone" dataKey="vr" stroke="#ef4444" strokeWidth={2} dot={false} name="VR" />
              <Line type="monotone" dataKey="vy" stroke="#facc15" strokeWidth={2} dot={false} name="VY" />
              <Line type="monotone" dataKey="vb" stroke="#3b82f6" strokeWidth={2} dot={false} name="VB" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Insights */}
        <div className="lg:col-span-12 space-y-3">
          <h2 className="text-xl font-bold">Auto-Generated Insights</h2>
          {insights.map((insight, i) => {
            const Icon = insight.icon;
            const colors = {
              warning: 'border-yellow-500/50 bg-yellow-500/10',
              alert: 'border-red-500/50 bg-red-500/10',
              info: 'border-blue-500/50 bg-blue-500/10'
            };
            return (
              <div key={i} className={`border-l-4 ${colors[insight.type]} backdrop-blur rounded-lg p-4`}>
                <div className="flex items-start gap-3">
                  <Icon className="w-5 h-5 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <h3 className="font-bold mb-1">{insight.title}</h3>
                    <p className="text-slate-300 text-sm mb-2">{insight.desc}</p>
                    <div className="text-xs text-slate-400 font-medium">💡 {insight.impact}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;