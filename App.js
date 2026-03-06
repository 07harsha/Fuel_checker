import { useState, useRef, useCallback } from "react";

const FUEL_COLORS = {
  "Petrol":   { bg: "#FF6B35", icon: "⛽" },
  "Diesel":   { bg: "#2C7BE5", icon: "🛢️" },
  "Electric": { bg: "#00C896", icon: "⚡" },
  "Hybrid":   { bg: "#8B5CF6", icon: "🔋" },
  "CNG":      { bg: "#F59E0B", icon: "💨" },
  "LPG":      { bg: "#EF4444", icon: "🔥" },
  "Hydrogen": { bg: "#06B6D4", icon: "💧" },
  "Unknown":  { bg: "#6B7280", icon: "❓" },
};

function hexToRgb(hex) {
  return `${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)}`;
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export default function App() {
  const [vehicles, setVehicles] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processingLabel, setProcessingLabel] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [activeFilter, setActiveFilter] = useState("All");
  const [viewMode, setViewMode] = useState("grid");
  const [apiKey, setApiKey] = useState(process.env.REACT_APP_ANTHROPIC_API_KEY || "");
  const [showKeyInput, setShowKeyInput] = useState(!process.env.REACT_APP_ANTHROPIC_API_KEY);
  const fileRef = useRef();

  const parseNumbers = (text) =>
    [...new Set(text.split(/[\n,;]+/).map(l => l.trim()).filter(Boolean))];

  const callAI = async (numbers) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4000,
        messages: [{
          role: "user",
          content: `You are a vehicle registration expert. For each vehicle number below, identify the fuel type based on registration pattern, country format, and year indicators.

Vehicle numbers:
${numbers.join("\n")}

Respond ONLY with a valid JSON array. Each object must have:
- "number": exact vehicle number
- "fuel": one of Petrol, Diesel, Electric, CNG, LPG, Hybrid, Hydrogen, Unknown
- "confidence": "High", "Medium", or "Low"
- "reason": one-line explanation (max 12 words)
- "country": likely country/region
- "year": estimated registration year or range or "Unknown"

Return ONLY the JSON array, no markdown, no extra text.`
        }]
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    const text = data.content.map(c => c.text || "").join("");
    return JSON.parse(text.replace(/```json|```/g, "").trim());
  };

  const processBatch = async (numbers) => {
    setIsProcessing(true);
    setVehicles([]);
    setProgress(0);
    const BATCH = 20;
    const batches = [];
    for (let i = 0; i < numbers.length; i += BATCH) batches.push(numbers.slice(i, i + BATCH));
    let all = [];
    for (let b = 0; b < batches.length; b++) {
      setProcessingLabel(`Batch ${b+1} of ${batches.length} · ${batches[b].length} vehicles`);
      try {
        const results = await callAI(batches[b]);
        all = [...all, ...results];
      } catch {
        all = [...all, ...batches[b].map(n => ({ number: n, fuel: "Unknown", confidence: "Low", reason: "Analysis failed", country: "Unknown", year: "Unknown" }))];
      }
      setVehicles([...all]);
      setProgress(Math.round(((b+1)/batches.length)*100));
      if (b < batches.length - 1) await sleep(600);
    }
    setIsProcessing(false);
    setProcessingLabel("");
  };

  const handleProcess = () => {
    const nums = parseNumbers(inputText);
    if (nums.length && apiKey) processBatch(nums);
  };

  const handleFile = (file) => {
    const r = new FileReader();
    r.onload = e => setInputText(e.target.result);
    r.readAsText(file);
  };

  const handleDrop = useCallback(e => {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files[0]; if (f) handleFile(f);
  }, []);

  const fuelSummary = vehicles.reduce((a, v) => { a[v.fuel] = (a[v.fuel]||0)+1; return a; }, {});
  const fuelTypes = ["All", ...Object.keys(fuelSummary)];
  const filtered = activeFilter === "All" ? vehicles : vehicles.filter(v => v.fuel === activeFilter);

  const exportCSV = () => {
    const rows = [["Vehicle Number","Fuel Type","Confidence","Country","Year","Reason"], ...vehicles.map(v => [v.number,v.fuel,v.confidence,v.country,v.year,v.reason])];
    const blob = new Blob([rows.map(r=>r.join(",")).join("\n")], {type:"text/csv"});
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "fuel_report.csv"; a.click();
  };

  const numCount = parseNumbers(inputText).length;

  return (
    <div style={{ minHeight:"100vh", background:"#0A0E1A", fontFamily:"'DM Sans','Segoe UI',sans-serif", color:"#E8EAF0" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700;800&family=DM+Mono:wght@500;700&display=swap');
        *{box-sizing:border-box;}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        ::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:rgba(255,255,255,.1);border-radius:10px}
        textarea:focus{outline:none;border-color:rgba(0,200,150,.5)!important;box-shadow:0 0 0 3px rgba(0,200,150,.08)!important}
        input:focus{outline:none;border-color:rgba(0,200,150,.5)!important}
        .card:hover{transform:translateY(-3px);box-shadow:var(--hover-shadow)!important}
        tr:hover td{background:rgba(255,255,255,.02)}
      `}</style>

      {/* bg glow */}
      <div style={{position:"fixed",inset:0,pointerEvents:"none",background:"radial-gradient(ellipse 70% 40% at 15% 0%,rgba(0,200,150,.07) 0%,transparent 60%),radial-gradient(ellipse 60% 40% at 85% 100%,rgba(99,102,241,.07) 0%,transparent 60%)"}}/>

      <div style={{position:"relative",zIndex:1,maxWidth:1200,margin:"0 auto",padding:"36px 20px"}}>

        {/* Header */}
        <div style={{textAlign:"center",marginBottom:48}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:8,background:"rgba(0,200,150,.1)",border:"1px solid rgba(0,200,150,.25)",borderRadius:100,padding:"5px 16px",marginBottom:18,fontSize:12,color:"#00C896",letterSpacing:".08em",textTransform:"uppercase",fontWeight:700}}>
            <span style={{width:6,height:6,borderRadius:"50%",background:"#00C896",animation:"pulse 2s infinite"}}/>
            AI-Powered · Real-Time Analysis
          </div>
          <h1 style={{fontSize:"clamp(2.2rem,5vw,3.8rem)",fontWeight:800,margin:0,lineHeight:1.1,background:"linear-gradient(135deg,#fff 30%,#00C896 100%)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",letterSpacing:"-.02em"}}>
            VehicleFuel<span style={{WebkitTextFillColor:"#00C896"}}>AI</span>
          </h1>
          <p style={{color:"#6B7280",marginTop:10,fontSize:15,maxWidth:480,margin:"10px auto 0"}}>
            Upload thousands of vehicle numbers — AI instantly identifies their fuel type
          </p>
        </div>

        {/* API Key banner */}
        {showKeyInput && (
          <div style={{background:"rgba(245,158,11,.08)",border:"1px solid rgba(245,158,11,.25)",borderRadius:16,padding:"18px 22px",marginBottom:24,display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}>
            <span style={{fontSize:20}}>🔑</span>
            <div style={{flex:1}}>
              <div style={{fontWeight:700,fontSize:14,marginBottom:6,color:"#F59E0B"}}>Enter your Anthropic API Key</div>
              <input
                type="password" placeholder="sk-ant-..." value={apiKey}
                onChange={e=>setApiKey(e.target.value)}
                style={{width:"100%",maxWidth:420,background:"rgba(0,0,0,.3)",border:"1px solid rgba(255,255,255,.15)",borderRadius:10,padding:"9px 14px",color:"#fff",fontSize:14,fontFamily:"'DM Mono',monospace"}}
              />
              <div style={{fontSize:12,color:"#6B7280",marginTop:5}}>Your key stays in your browser. Get one at <a href="https://console.anthropic.com" target="_blank" rel="noreferrer" style={{color:"#F59E0B"}}>console.anthropic.com</a></div>
            </div>
            {apiKey && <button onClick={()=>setShowKeyInput(false)} style={{background:"#F59E0B",color:"#0A0E1A",border:"none",borderRadius:10,padding:"9px 18px",fontWeight:700,cursor:"pointer",fontSize:14}}>Save ✓</button>}
          </div>
        )}

        {/* Input */}
        <div style={{background:"rgba(255,255,255,.025)",border:"1px solid rgba(255,255,255,.07)",borderRadius:20,padding:24,marginBottom:20,backdropFilter:"blur(10px)"}}>
          <div style={{display:"flex",gap:14,marginBottom:14,flexWrap:"wrap"}}>
            <div
              onDragOver={e=>{e.preventDefault();setDragOver(true)}}
              onDragLeave={()=>setDragOver(false)}
              onDrop={handleDrop}
              onClick={()=>fileRef.current.click()}
              style={{flex:"0 0 auto",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,padding:"20px 24px",border:`2px dashed ${dragOver?"#00C896":"rgba(255,255,255,.12)"}`,borderRadius:14,cursor:"pointer",transition:"all .2s",background:dragOver?"rgba(0,200,150,.05)":"transparent",minWidth:150,textAlign:"center"}}
            >
              <span style={{fontSize:34}}>📂</span>
              <span style={{fontSize:12,color:"#6B7280"}}>Drop or click<br/><span style={{color:"#00C896"}}.txt / .csv</span></span>
              <input ref={fileRef} type="file" accept=".txt,.csv" style={{display:"none"}} onChange={e=>e.target.files[0]&&handleFile(e.target.files[0])}/>
            </div>
            <textarea
              value={inputText} onChange={e=>setInputText(e.target.value)}
              placeholder={"Paste vehicle numbers here...\n\nMH12AB1234\nKA05MN4567\nDL3CAF0001\nTN09BZ9999\n...(one per line or comma-separated)"}
              style={{flex:1,minHeight:160,background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.09)",borderRadius:12,padding:"14px 16px",color:"#E8EAF0",fontSize:14,resize:"vertical",fontFamily:"'DM Mono',monospace",lineHeight:1.7,transition:"border .2s,box-shadow .2s"}}
            />
          </div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
            <span style={{fontSize:13,color:numCount>0?"#00C896":"#6B7280"}}>
              {numCount>0?`✓ ${numCount} vehicle numbers detected`:"Enter vehicle numbers to begin"}
            </span>
            <div style={{display:"flex",gap:10,alignItems:"center"}}>
              {!apiKey&&<span style={{fontSize:12,color:"#EF4444"}}>⚠ API key required</span>}
              <button onClick={()=>setShowKeyInput(v=>!v)} style={{background:"rgba(255,255,255,.05)",border:"1px solid rgba(255,255,255,.1)",color:"#8892A4",borderRadius:10,padding:"9px 14px",cursor:"pointer",fontSize:13}}>🔑 API Key</button>
              <button
                onClick={handleProcess}
                disabled={isProcessing||numCount===0||!apiKey}
                style={{background:isProcessing||!apiKey?"rgba(0,200,150,.15)":"linear-gradient(135deg,#00C896,#00A878)",color:isProcessing||!apiKey?"#00C896":"#0A0E1A",border:"none",borderRadius:12,padding:"10px 28px",fontSize:14,fontWeight:700,cursor:isProcessing||!apiKey?"not-allowed":"pointer",transition:"all .2s",boxShadow:isProcessing||!apiKey?"none":"0 4px 20px rgba(0,200,150,.3)"}}
              >
                {isProcessing?"🔄 Analyzing...":"🚗 Identify Fuel Types"}
              </button>
            </div>
          </div>

          {isProcessing&&(
            <div style={{marginTop:18}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:7,fontSize:12}}>
                <span style={{color:"#6B7280"}}>{processingLabel}</span>
                <span style={{color:"#00C896",fontWeight:700}}>{progress}%</span>
              </div>
              <div style={{height:5,background:"rgba(255,255,255,.06)",borderRadius:10,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${progress}%`,background:"linear-gradient(90deg,#00C896,#00E5B0)",transition:"width .4s ease",boxShadow:"0 0 10px rgba(0,200,150,.4)",borderRadius:10}}/>
              </div>
            </div>
          )}
        </div>

        {/* Summary */}
        {Object.keys(fuelSummary).length>0&&(
          <div style={{marginBottom:20}}>
            <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:12,alignItems:"center"}}>
              {Object.entries(fuelSummary).sort((a,b)=>b[1]-a[1]).map(([fuel,count])=>{
                const m=FUEL_COLORS[fuel]||FUEL_COLORS.Unknown;
                return(
                  <div key={fuel} onClick={()=>setActiveFilter(activeFilter===fuel?"All":fuel)}
                    style={{background:`rgba(${hexToRgb(m.bg)},.1)`,border:`1px solid rgba(${hexToRgb(m.bg)},.3)`,borderRadius:12,padding:"10px 16px",display:"flex",alignItems:"center",gap:8,cursor:"pointer",transition:"all .2s",boxShadow:activeFilter===fuel?`0 0 0 2px ${m.bg}`:"none"}}>
                    <span style={{fontSize:20}}>{m.icon}</span>
                    <div><div style={{fontSize:17,fontWeight:800,color:m.bg,lineHeight:1}}>{count}</div><div style={{fontSize:11,color:"#6B7280",fontWeight:600,marginTop:2}}>{fuel}</div></div>
                  </div>
                );
              })}
              <div style={{marginLeft:"auto",display:"flex",gap:8}}>
                <button onClick={exportCSV} style={{background:"rgba(255,255,255,.06)",border:"1px solid rgba(255,255,255,.1)",color:"#E8EAF0",borderRadius:10,padding:"8px 14px",cursor:"pointer",fontSize:13,fontWeight:600}}>⬇ CSV</button>
                {["grid","table"].map(m=>(
                  <button key={m} onClick={()=>setViewMode(m)} style={{background:viewMode===m?"rgba(0,200,150,.15)":"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.1)",color:viewMode===m?"#00C896":"#8892A4",borderRadius:10,padding:"8px 12px",cursor:"pointer",fontSize:16}}>
                    {m==="grid"?"⊞":"☰"}
                  </button>
                ))}
              </div>
            </div>
            <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
              {fuelTypes.map(f=>(
                <button key={f} onClick={()=>setActiveFilter(f)} style={{background:activeFilter===f?"#00C896":"rgba(255,255,255,.05)",color:activeFilter===f?"#0A0E1A":"#8892A4",border:"1px solid rgba(255,255,255,.08)",borderRadius:100,padding:"4px 13px",fontSize:12,fontWeight:700,cursor:"pointer",transition:"all .15s"}}>
                  {f} ({f==="All"?vehicles.length:fuelSummary[f]||0})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Grid */}
        {viewMode==="grid"&&filtered.length>0&&(
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(210px,1fr))",gap:12}}>
            {filtered.map((v,i)=>{
              const m=FUEL_COLORS[v.fuel]||FUEL_COLORS.Unknown;
              const cc=v.confidence==="High"?"#00C896":v.confidence==="Medium"?"#F59E0B":"#EF4444";
              return(
                <div key={i} className="card" style={{"--hover-shadow":`0 8px 24px rgba(${hexToRgb(m.bg)},.18)`,background:"rgba(255,255,255,.03)",border:`1px solid rgba(${hexToRgb(m.bg)},.2)`,borderRadius:14,padding:16,transition:"transform .2s,box-shadow .2s",animation:"fadeUp .3s ease both",animationDelay:`${Math.min(i*.025,.5)}s`,cursor:"default"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:14,fontWeight:700,color:"#fff",letterSpacing:".04em",wordBreak:"break-all"}}>{v.number}</span>
                    <span style={{fontSize:22,marginLeft:8}}>{m.icon}</span>
                  </div>
                  <div style={{display:"inline-block",background:`rgba(${hexToRgb(m.bg)},.15)`,color:m.bg,borderRadius:7,padding:"3px 9px",fontSize:12,fontWeight:700,marginBottom:8}}>{v.fuel}</div>
                  <div style={{fontSize:12,color:"#6B7280",lineHeight:1.5,marginBottom:10}}>{v.reason}</div>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:11}}>
                    <span style={{color:"#374151"}}>{v.country} · {v.year}</span>
                    <span style={{color:cc,fontWeight:700}}>{v.confidence}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Table */}
        {viewMode==="table"&&filtered.length>0&&(
          <div style={{background:"rgba(255,255,255,.02)",border:"1px solid rgba(255,255,255,.07)",borderRadius:16,overflow:"auto"}}>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
              <thead>
                <tr style={{background:"rgba(255,255,255,.04)",borderBottom:"1px solid rgba(255,255,255,.07)"}}>
                  {["#","Vehicle Number","Fuel Type","Country","Year","Confidence","Reason"].map(h=>(
                    <th key={h} style={{padding:"13px 15px",textAlign:"left",color:"#6B7280",fontWeight:600,fontSize:11,letterSpacing:".06em",textTransform:"uppercase",whiteSpace:"nowrap"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((v,i)=>{
                  const m=FUEL_COLORS[v.fuel]||FUEL_COLORS.Unknown;
                  const cc=v.confidence==="High"?"#00C896":v.confidence==="Medium"?"#F59E0B":"#EF4444";
                  return(
                    <tr key={i} style={{borderBottom:"1px solid rgba(255,255,255,.04)",transition:"background .15s"}}>
                      <td style={{padding:"11px 15px",color:"#374151"}}>{i+1}</td>
                      <td style={{padding:"11px 15px",fontFamily:"'DM Mono',monospace",fontWeight:700,color:"#fff",whiteSpace:"nowrap"}}>{v.number}</td>
                      <td style={{padding:"11px 15px"}}><span style={{background:`rgba(${hexToRgb(m.bg)},.15)`,color:m.bg,borderRadius:6,padding:"3px 9px",fontWeight:700,fontSize:12,whiteSpace:"nowrap"}}>{m.icon} {v.fuel}</span></td>
                      <td style={{padding:"11px 15px",color:"#8892A4",whiteSpace:"nowrap"}}>{v.country}</td>
                      <td style={{padding:"11px 15px",color:"#8892A4",whiteSpace:"nowrap"}}>{v.year}</td>
                      <td style={{padding:"11px 15px",color:cc,fontWeight:700,whiteSpace:"nowrap"}}>{v.confidence}</td>
                      <td style={{padding:"11px 15px",color:"#6B7280",maxWidth:200}}>{v.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Empty */}
        {!isProcessing&&vehicles.length===0&&(
          <div style={{textAlign:"center",padding:"70px 20px",border:"1px dashed rgba(255,255,255,.07)",borderRadius:20}}>
            <div style={{fontSize:60,marginBottom:16}}>🚗</div>
            <div style={{fontSize:19,fontWeight:700,marginBottom:6}}>Ready to Analyze</div>
            <div style={{color:"#6B7280",fontSize:14}}>Paste vehicle registration numbers above and click Identify Fuel Types</div>
            <div style={{marginTop:22,display:"flex",gap:10,justifyContent:"center",flexWrap:"wrap"}}>
              {["MH12AB1234 → Petrol","DL8CAF0001 → CNG","KA01AB1234 → Diesel","TN05EV001 → Electric"].map(ex=>(
                <span key={ex} style={{background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.07)",borderRadius:8,padding:"5px 12px",fontSize:12,color:"#6B7280",fontFamily:"'DM Mono',monospace"}}>{ex}</span>
              ))}
            </div>
          </div>
        )}

        <p style={{textAlign:"center",marginTop:40,fontSize:11,color:"#1F2937"}}>Powered by Claude AI · Results are AI-estimated · Verify with official databases</p>
      </div>
    </div>
  );
}
