import Head from "next/head";
import { useState, useRef, useEffect } from "react";

const buildSystemPrompt = (tarifs) => `Tu es un assistant expert en devis pour artisans du bâtiment.
Tarifs personnalisés de l'artisan (utilise-les en priorité):
${tarifs.length > 0 ? tarifs.map(t => `- ${t.designation}: ${t.prix} €/${t.unite}`).join("\n") : "Aucun tarif personnalisé, utilise les prix du marché France 2024."}
Réponds TOUJOURS en JSON:
{"message":"","devis_pret":false,"devis":{"titre":"","metier":"","description_travaux":"","lignes":[{"designation":"","quantite":0,"unite":"m²","prix_unitaire":0,"total":0}],"sous_total_ht":0,"tva_taux":10,"tva_montant":0,"total_ttc":0,"duree_estimee":"","validite":"30 jours"},"questions_manquantes":[]}
TVA 10% rénovation, 20% neuf. Si infos manquantes, devis_pret: false.`;

const FORM_PROMPT = (tarifs) => `Expert devis artisans. Génère un devis complet.
Tarifs: ${tarifs.length > 0 ? tarifs.map(t=>`${t.designation}:${t.prix}€/${t.unite}`).join(",") : "prix marché France 2024"}
Réponds UNIQUEMENT en JSON:
{"message":"","devis_pret":true,"devis":{"titre":"","metier":"","description_travaux":"","lignes":[{"designation":"","quantite":0,"unite":"","prix_unitaire":0,"total":0}],"sous_total_ht":0,"tva_taux":10,"tva_montant":0,"total_ttc":0,"duree_estimee":"","validite":"30 jours"},"questions_manquantes":[]}`;

const METIERS = ["Peintre","Carreleur","Plombier","Électricien","Maçon","Menuisier","Couvreur","Plaquiste","Chauffagiste","Serrurier","Jardinier","Autre"];
const UNITES = ["m²","ml","u","forfait","h","kg","m³"];

const callAPI = async (system, messages) => {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 2000, system, messages })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error("Erreur API " + res.status + ": " + (err?.error?.message || res.statusText));
  }
  const data = await res.json();
  const raw = data.content.map(i => i.text || "").join("");
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("Réponse invalide de l'IA: " + raw.slice(0, 100));
  return JSON.parse(jsonMatch[0]);
};

const genId = () => `DEV-${Date.now().toString().slice(-6)}`;
const todayFr = () => new Date().toLocaleDateString("fr-FR");

const printDevis = (devis, artisan, client, num) => {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Devis ${num}</title>
  <style>body{font-family:'Segoe UI',sans-serif;color:#111;padding:40px;max-width:800px;margin:0 auto}
  .header{display:flex;justify-content:space-between;margin-bottom:28px}
  .badge{background:#f59e0b;color:#000;font-weight:800;font-size:20px;padding:8px 16px;border-radius:8px;display:inline-block}
  .meta{font-size:12px;color:#777;margin-top:3px}
  .client-box{background:#f5f5f5;padding:14px 16px;border-radius:8px;margin-bottom:20px}
  .label{font-size:10px;font-weight:700;color:#aaa;text-transform:uppercase;margin-bottom:4px}
  table{width:100%;border-collapse:collapse;margin-bottom:18px}
  th{background:#111;color:#fff;padding:9px 11px;font-size:11px;text-align:right}th:first-child{text-align:left}
  td{padding:9px 11px;font-size:13px;text-align:right;border-bottom:1px solid #eee}td:first-child{text-align:left}
  tr:nth-child(even){background:#fafafa}
  .totals{display:flex;justify-content:flex-end;margin-bottom:28px}
  .trow{display:flex;justify-content:space-between;padding:5px 0;font-size:13px;color:#666;border-bottom:1px solid #eee}
  .tfinal{display:flex;justify-content:space-between;padding:10px 0;font-weight:800;font-size:16px;border-top:2px solid #111}
  .tfinal span:last-child{color:#d97706}
  .sigs{display:flex;justify-content:space-between;margin-top:40px;padding-top:20px;border-top:1px solid #eee}
  .sig{font-size:12px;color:#aaa}.sigline{width:180px;border-top:1px solid #ddd;margin-top:48px}</style></head><body>
  <div class="header">
    <div><strong style="font-size:20px;font-weight:800">${artisan.nom||"Artisan"}</strong>
    ${artisan.siret?`<div class="meta">SIRET : ${artisan.siret}</div>`:""}
    ${artisan.tel?`<div class="meta">Tél : ${artisan.tel}</div>`:""}
    ${artisan.email?`<div class="meta">${artisan.email}</div>`:""}</div>
    <div style="text-align:right"><div class="badge">DEVIS</div>
    <div class="meta">N° ${num}</div><div class="meta">Date : ${todayFr()}</div><div class="meta">Valable : ${devis.validite}</div></div>
  </div>
  <div class="client-box"><div class="label">Client</div><strong>${client.nom||"—"}</strong>
  ${client.adresse?`<div style="font-size:13px;color:#555">${client.adresse}</div>`:""}
  ${client.ville?`<div style="font-size:13px;color:#555">${client.ville}</div>`:""}</div>
  <div style="margin-bottom:18px"><strong>Objet :</strong> ${devis.titre}<br>
  <span style="font-size:12px;color:#666">${devis.description_travaux}</span><br>
  <span style="font-size:11px;color:#aaa">Durée estimée : ${devis.duree_estimee}</span></div>
  <table><thead><tr><th>Désignation</th><th>Qté</th><th>Unité</th><th>P.U. HT</th><th>Total HT</th></tr></thead>
  <tbody>${devis.lignes.map((l,i)=>`<tr><td>${l.designation}</td><td>${l.quantite}</td><td>${l.unite}</td><td>${Number(l.prix_unitaire).toFixed(2)} €</td><td><strong>${Number(l.total).toFixed(2)} €</strong></td></tr>`).join("")}</tbody></table>
  <div class="totals"><div style="width:250px">
  <div class="trow"><span>Sous-total HT</span><span>${Number(devis.sous_total_ht).toFixed(2)} €</span></div>
  <div class="trow"><span>TVA ${devis.tva_taux}%</span><span>${Number(devis.tva_montant).toFixed(2)} €</span></div>
  <div class="tfinal"><span>TOTAL TTC</span><span>${Number(devis.total_ttc).toFixed(2)} €</span></div></div></div>
  <div class="sigs"><div class="sig">Signature artisan :<div class="sigline"></div></div>
  <div class="sig" style="text-align:center">Bon pour accord (date + "Lu et approuvé") :<div class="sigline" style="margin:48px auto 0"></div></div></div>
  </body></html>`;
  const w = window.open("","_blank"); w.document.write(html); w.document.close(); w.focus(); setTimeout(()=>w.print(),500);
};

function AgentDevis() {
  const [mode, setMode] = useState("accueil");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [devis, setDevis] = useState(null);
  const [devisNum, setDevisNum] = useState(genId());
  const [client, setClient] = useState({ nom:"", adresse:"", ville:"", email:"" });
  const [artisan, setArtisan] = useState({ nom:"", siret:"", tel:"", email:"" });
  const [tarifs, setTarifs] = useState([]);
  const [newTarif, setNewTarif] = useState({ designation:"", prix:"", unite:"m²" });
  const [historique, setHistorique] = useState([]);
  const [toast, setToast] = useState(null);
  const [formData, setFormData] = useState({ metier:"", description:"", lignes:[{ designation:"", quantite:"", unite:"m²", details:"" }], typeChantier:"renovation", notes:"" });
  const [schemaImage, setSchemaImage] = useState(null);
  const [schemaPreview, setSchemaPreview] = useState(null);
  const [schemaMetier, setSchemaMetier] = useState("");
  const [schemaNotes, setSchemaNotes] = useState("");
  const fileInputRef = useRef(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceInterim, setVoiceInterim] = useState("");
  const recognitionRef = useRef(null);

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { showToast("❌ Micro non supporté sur ce navigateur", "#ef4444"); return; }
    const rec = new SpeechRecognition();
    rec.lang = "fr-FR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onstart = () => setIsListening(true);
    rec.onend = () => { setIsListening(false); setVoiceInterim(""); };
    rec.onerror = (e) => { setIsListening(false); showToast("❌ Erreur micro: " + e.error, "#ef4444"); };
    rec.onresult = (e) => {
      let final = "", interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript + " ";
        else interim += e.results[i][0].transcript;
      }
      if (final) setVoiceTranscript(t => t + final);
      setVoiceInterim(interim);
    };
    recognitionRef.current = rec;
    rec.start();
  };

  const stopListening = () => { recognitionRef.current?.stop(); setIsListening(false); };

  const generateFromVoice = async () => {
    if (!voiceTranscript.trim()) return;
    setIsLoading(true);
    try {
      const parsed = await callAPI(buildSystemPrompt(tarifs), [{ role:"user", content: "Génère un devis à partir de cette description vocale: " + voiceTranscript }]);
      if (parsed.devis_pret && parsed.devis) { setDevis(parsed.devis); setDevisNum(genId()); setMode("devis"); }
      else { showToast(parsed.message || "Infos insuffisantes", "#f59e0b"); }
    } catch(e) { showToast("❌ " + (e.message || "Erreur"), "#ef4444"); }
    setIsLoading(false);
  };
  const chatEndRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior:"smooth" }); }, [chatMessages]);

  useEffect(() => {
    (async () => {
      try { const r = await window.storage.get("artisan"); if(r) setArtisan(JSON.parse(r.value)); } catch {}
      try { const r = await window.storage.get("tarifs"); if(r) setTarifs(JSON.parse(r.value)); } catch {}
      try { const r = await window.storage.get("historique"); if(r) setHistorique(JSON.parse(r.value)); } catch {}
    })();
  }, []);

  const showToast = (msg, color="#10b981") => { setToast({ msg, color }); setTimeout(()=>setToast(null), 2500); };

  const saveArtisan = async (a) => { setArtisan(a); try { await window.storage.set("artisan", JSON.stringify(a)); } catch {} };
  const saveTarifs = async (t) => { setTarifs(t); try { await window.storage.set("tarifs", JSON.stringify(t)); } catch {} };
  const saveToHistory = async (d, num, cl) => {
    const entry = { id:num, date:todayFr(), titre:d.titre, total:d.total_ttc, client:cl.nom, metier:d.metier, devis:d, client_info:cl, artisan_info:artisan };
    const updated = [entry, ...historique].slice(0,20);
    setHistorique(updated);
    try { await window.storage.set("historique", JSON.stringify(updated)); } catch {}
    showToast("💾 Devis sauvegardé !");
  };

  const sendChat = async () => {
    if (!chatInput.trim() || isLoading) return;
    const msg = chatInput.trim(); setChatInput("");
    const msgs = [...chatMessages, { role:"user", content:msg }];
    setChatMessages(msgs); setIsLoading(true);
    try {
      const parsed = await callAPI(buildSystemPrompt(tarifs), msgs.map(m=>({ role:m.role, content:m.content })));
      setChatMessages([...msgs, { role:"assistant", content:parsed.message, parsed }]);
      if (parsed.devis_pret && parsed.devis) { setDevis(parsed.devis); setDevisNum(genId()); }
    } catch(e) {
      const errMsg = e.message || "Erreur inconnue";
      setChatMessages([...msgs, { role:"assistant", content:errMsg, parsed:{ message:"❌ " + errMsg + "\n\nRéessayez ou reformulez votre demande.", devis_pret:false } }]);
    }
    setIsLoading(false);
  };

  const generateFromForm = async () => {
    setIsLoading(true);
    const prompt = `Devis pour ${formData.metier}. ${formData.typeChantier==="renovation"?"Rénovation TVA 10%":"Neuf TVA 20%"}. Description: ${formData.description}. Lignes: ${formData.lignes.map((l,i)=>`${i+1}. ${l.designation} ${l.quantite} ${l.unite} ${l.details}`).join(", ")}. ${formData.notes}`;
    try {
      const parsed = await callAPI(FORM_PROMPT(tarifs), [{ role:"user", content:prompt }]);
      if (parsed.devis) { setDevis(parsed.devis); setDevisNum(genId()); setMode("devis"); }
    } catch(e) { showToast("❌ " + (e.message || "Erreur"), "#ef4444"); }
    setIsLoading(false);
  };

  const handlePDF = () => { saveToHistory(devis, devisNum, client); printDevis(devis, artisan, client, devisNum); };
  const handleEmail = () => {
    const sub = encodeURIComponent(`Devis ${devisNum} - ${devis?.titre||""}`);
    const body = encodeURIComponent(`Bonjour ${client.nom||""},\n\nVeuillez trouver votre devis N°${devisNum} pour un montant de ${Number(devis?.total_ttc||0).toFixed(2)} € TTC.\n\nCordialement,\n${artisan.nom}`);
    window.open(`mailto:${client.email||""}?subject=${sub}&body=${body}`);
  };

  const generateFromSchema = async () => {
    if (!schemaImage) return;
    setIsLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 2000,
          system: FORM_PROMPT(tarifs),
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: schemaImage.type, data: schemaImage.data } },
              { type: "text", text: `Analyse ce schéma/plan/photo de chantier et génère un devis complet et détaillé.${schemaMetier ? " Métier: " + schemaMetier + "." : ""} ${schemaNotes ? "Notes: " + schemaNotes : ""} Déduis les surfaces, quantités et prestations nécessaires à partir de ce que tu vois.` }
            ]
          }]
        })
      });
      if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error("Erreur API " + res.status + ": " + (e?.error?.message||"")); }
      const data = await res.json();
      const raw = data.content.map(i => i.text || "").join("");
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("Réponse invalide");
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.devis) { setDevis(parsed.devis); setDevisNum(genId()); setMode("devis"); }
    } catch(e) { showToast("❌ " + (e.message || "Erreur"), "#ef4444"); }
    setIsLoading(false);
  };

  const addLigne = () => setFormData(f=>({ ...f, lignes:[...f.lignes, { designation:"", quantite:"", unite:"m²", details:"" }] }));
  const removeLigne = (i) => setFormData(f=>({ ...f, lignes:f.lignes.filter((_,j)=>j!==i) }));
  const updateLigne = (i,k,v) => setFormData(f=>{ const l=[...f.lignes]; l[i]={...l[i],[k]:v}; return {...f,lignes:l}; });

  const I = { background:"#0f0f0f", border:"1px solid #2a2a2a", borderRadius:8, padding:"10px 12px", color:"#f0ede8", fontSize:13, outline:"none", width:"100%", boxSizing:"border-box" };
  const CARD = { background:"#161616", border:"1px solid #1e1e1e", borderRadius:12, padding:20, marginBottom:16 };
  const BTN = (c="#f59e0b") => ({ background:`linear-gradient(135deg,${c},${c}cc)`, border:"none", borderRadius:8, padding:"10px 16px", color:c==="#f59e0b"?"#000":"#fff", fontWeight:700, cursor:"pointer", fontSize:13 });
  const OUTLINE = { background:"transparent", border:"1px solid #2a2a2a", borderRadius:8, padding:"9px 15px", color:"#666", cursor:"pointer", fontSize:13 };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0a", fontFamily:"'DM Sans','Segoe UI',sans-serif", color:"#f0ede8" }}>

      {/* TOAST */}
      {toast && <div style={{ position:"fixed", bottom:24, left:"50%", transform:"translateX(-50%)", background:toast.color, color:"#fff", padding:"10px 20px", borderRadius:20, fontWeight:700, fontSize:13, zIndex:999, boxShadow:"0 4px 20px #0008" }}>{toast.msg}</div>}

      {/* HEADER */}
      <header style={{ borderBottom:"1px solid #161616", padding:"13px 22px", display:"flex", alignItems:"center", justifyContent:"space-between", background:"#0f0f0f", position:"sticky", top:0, zIndex:50 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, cursor:"pointer" }} onClick={()=>setMode("accueil")}>
          <div style={{ width:33, height:33, borderRadius:8, background:"linear-gradient(135deg,#f59e0b,#d97706)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16 }}>🔨</div>
          <div><div style={{ fontWeight:800, fontSize:14 }}>DevisIA</div><div style={{ fontSize:10, color:"#444" }}>Agent devis artisans</div></div>
        </div>
        <div style={{ display:"flex", gap:7 }}>
          {[["history","📁"],["settings","⚙️"]].map(([m,ic])=>(
            <button key={m} onClick={()=>setMode(mode===m?"accueil":m)} style={{ ...OUTLINE, padding:"7px 12px", color:mode===m?"#f59e0b":"#555", borderColor:mode===m?"#f59e0b33":"#1e1e1e" }}>{ic} {m==="history"?"Historique":"Paramètres"}</button>
          ))}
        </div>
      </header>

      {/* ACCUEIL */}
      {mode==="accueil" && (
        <div style={{ maxWidth:600, margin:"0 auto", padding:"56px 24px" }}>
          <h1 style={{ fontSize:34, fontWeight:800, letterSpacing:"-1px", lineHeight:1.1, marginBottom:10 }}>Générez vos devis<br/><span style={{ color:"#f59e0b" }}>en 2 minutes.</span></h1>
          <p style={{ color:"#555", fontSize:14, marginBottom:38 }}>Entrez vos mesures — l'IA génère un devis professionnel prêt à signer.</p>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
            {[{ k:"chat", ic:"💬", t:"Chat libre", d:"Décrivez librement vos travaux.", c:"#f59e0b" },{ k:"form", ic:"📋", t:"Formulaire guidé", d:"Étape par étape, structuré.", c:"#3b82f6" }].map(x=>(
              <button key={x.k} onClick={()=>setMode(x.k)} style={{ background:`${x.c}0d`, border:`1px solid ${x.c}2a`, borderRadius:12, padding:"20px 16px", cursor:"pointer", textAlign:"left", color:"#f0ede8" }}>
                <div style={{ fontSize:24, marginBottom:8 }}>{x.ic}</div>
                <div style={{ fontWeight:700, fontSize:14, marginBottom:4 }}>{x.t}</div>
                <div style={{ fontSize:12, color:"#666" }}>{x.d}</div>
              </button>
            ))}
          </div>
          <button onClick={()=>setMode("schema")} style={{ width:"100%", background:"linear-gradient(135deg,#7c3aed0d,#a855f70d)", border:"1px solid #7c3aed33", borderRadius:12, padding:"18px 20px", cursor:"pointer", textAlign:"left", color:"#f0ede8", marginBottom:20, display:"flex", alignItems:"center", gap:16 }}>
            <div style={{ fontSize:28, flexShrink:0 }}>🗺️</div>
            <div>
              <div style={{ fontWeight:700, fontSize:14, marginBottom:3, color:"#c084fc" }}>Création de devis à partir de schémas</div>
              <div style={{ fontSize:12, color:"#666" }}>Importez une photo, un plan ou un schéma de chantier — l'IA analyse et génère le devis automatiquement.</div>
            </div>
            <div style={{ marginLeft:"auto", fontSize:18, color:"#7c3aed", flexShrink:0 }}>→</div>
          </button>
          <button onClick={()=>{ setVoiceTranscript(""); setMode("voice"); }} style={{ width:"100%", background:"linear-gradient(135deg,#0f2a1a,#0a1f14)", border:"1px solid #10b98133", borderRadius:12, padding:"18px 20px", cursor:"pointer", textAlign:"left", color:"#f0ede8", marginBottom:20, display:"flex", alignItems:"center", gap:16 }}>
            <div style={{ fontSize:28, flexShrink:0 }}>🎙️</div>
            <div>
              <div style={{ fontWeight:700, fontSize:14, marginBottom:3, color:"#34d399" }}>Parler pour réaliser un devis</div>
              <div style={{ fontSize:12, color:"#666" }}>Décrivez vos travaux à voix haute — l'IA transcrit et génère le devis instantanément.</div>
            </div>
            <div style={{ marginLeft:"auto", fontSize:18, color:"#10b981", flexShrink:0 }}>→</div>
          </button>
          <div style={{ background:"#111", border:"1px solid #1a1a1a", borderRadius:10, padding:"13px 17px", display:"flex", gap:18, flexWrap:"wrap" }}>
            {["⚡ Instantané","📄 Export PDF","💌 Email client","💾 Historique","💰 Tarifs perso","🗺️ Analyse de schémas","🎙️ Mode vocal"].map(t=>(
              <span key={t} style={{ fontSize:11, color:"#444" }}>{t}</span>
            ))}
          </div>
        </div>
      )}

      {/* VOICE */}
      {mode==="voice" && (
        <div style={{ maxWidth:600, margin:"0 auto", padding:"28px 24px" }}>
          <h2 style={{ fontSize:17, fontWeight:700, marginBottom:4 }}>🎙️ Devis par la voix</h2>
          <p style={{ color:"#444", fontSize:12, marginBottom:22 }}>Parlez naturellement — décrivez les travaux, mesures et matériaux.</p>

          {/* Bouton micro */}
          <div style={{ textAlign:"center", marginBottom:24 }}>
            <button onClick={isListening ? stopListening : startListening} style={{ width:110, height:110, borderRadius:"50%", background:isListening?"linear-gradient(135deg,#ef4444,#dc2626)":"linear-gradient(135deg,#10b981,#059669)", border:"none", cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:6, margin:"0 auto", boxShadow:isListening?"0 0 0 12px #ef444422, 0 0 0 24px #ef44440a":"0 4px 24px #10b98144", transition:"all 0.3s" }}>
              <span style={{ fontSize:36 }}>{isListening ? "⏹️" : "🎙️"}</span>
              <span style={{ fontSize:11, fontWeight:700, color:"#fff" }}>{isListening ? "Arrêter" : "Parler"}</span>
            </button>
            {isListening && (
              <div style={{ marginTop:14, display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}>
                {[0,1,2,3,4].map(i=><div key={i} style={{ width:4, background:"#10b981", borderRadius:2, animation:"voiceBar 0.8s infinite", animationDelay:`${i*0.12}s`, minHeight:6 }} />)}
                <span style={{ fontSize:12, color:"#10b981", marginLeft:8 }}>Écoute en cours...</span>
              </div>
            )}
          </div>

          {/* Transcription */}
          <div style={{ background:"#161616", border:`1px solid ${voiceTranscript||voiceInterim?"#10b98133":"#1e1e1e"}`, borderRadius:12, padding:20, marginBottom:16, minHeight:120 }}>
            <div style={{ fontSize:11, fontWeight:700, color:"#444", textTransform:"uppercase", marginBottom:10 }}>Transcription</div>
            {!voiceTranscript && !voiceInterim && (
              <p style={{ color:"#333", fontSize:13, margin:0, fontStyle:"italic" }}>Appuyez sur le micro et parlez...</p>
            )}
            {voiceTranscript && <span style={{ fontSize:14, color:"#e0ded8", lineHeight:1.7 }}>{voiceTranscript}</span>}
            {voiceInterim && <span style={{ fontSize:14, color:"#666", fontStyle:"italic" }}>{voiceInterim}</span>}
          </div>

          {/* Édition manuelle */}
          {voiceTranscript && (
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:11, color:"#444", marginBottom:6 }}>Modifier si nécessaire :</div>
              <textarea value={voiceTranscript} onChange={e=>setVoiceTranscript(e.target.value)} style={{ background:"#0f0f0f", border:"1px solid #2a2a2a", borderRadius:8, padding:"10px 12px", color:"#f0ede8", fontSize:13, outline:"none", width:"100%", boxSizing:"border-box", minHeight:90, resize:"vertical" }} />
            </div>
          )}

          <div style={{ display:"flex", gap:10 }}>
            <button onClick={()=>setVoiceTranscript("")} style={{ flex:1, background:"transparent", border:"1px solid #222", borderRadius:9, padding:11, color:"#555", cursor:"pointer", fontSize:13 }}>🗑️ Effacer</button>
            <button onClick={generateFromVoice} disabled={isLoading||!voiceTranscript.trim()} style={{ flex:2, background:!voiceTranscript.trim()?"#1a1a1a":"linear-gradient(135deg,#10b981,#059669)", border:"none", borderRadius:9, padding:11, color:"#fff", fontWeight:700, cursor:voiceTranscript.trim()?"pointer":"not-allowed", fontSize:13, opacity:!voiceTranscript.trim()?0.4:1 }}>
              {isLoading?"⏳ Génération...":"⚡ Générer le devis"}
            </button>
          </div>

          <div style={{ background:"#111", border:"1px solid #1a1a1a", borderRadius:10, padding:"13px 16px", marginTop:16 }}>
            <p style={{ fontSize:12, color:"#444", margin:0, lineHeight:1.8 }}>
              💡 <strong style={{ color:"#34d399" }}>Exemple à dire :</strong><br/>
              <em style={{ color:"#333" }}>"Je dois poser du carrelage 60x60 dans une salle de bain de 8 mètres carrés, avec dépose de l'ancien carrelage et ragréage du sol."</em>
            </p>
          </div>
        </div>
      )}

      {/* SCHEMA */}
      {mode==="schema" && (
        <div style={{ maxWidth:620, margin:"0 auto", padding:"28px 24px" }}>
          <h2 style={{ fontSize:17, fontWeight:700, marginBottom:4 }}>🗺️ Devis à partir de schémas</h2>
          <p style={{ color:"#444", fontSize:12, marginBottom:22 }}>Importez un plan, schéma ou photo du chantier — l'IA analyse et génère le devis.</p>

          <div style={{ background:"#161616", border:"1px solid #1e1e1e", borderRadius:12, padding:20, marginBottom:16 }}>
            <h3 style={{ fontSize:12, fontWeight:700, color:"#c084fc", marginBottom:14, marginTop:0 }}>📎 Votre fichier</h3>
            <input ref={fileInputRef} type="file" accept="image/*" style={{ display:"none" }} onChange={e=>{
              const file = e.target.files[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = ev => {
                const base64 = ev.target.result.split(",")[1];
                setSchemaImage({ data: base64, type: file.type });
                setSchemaPreview(ev.target.result);
              };
              reader.readAsDataURL(file);
            }} />
            {!schemaPreview ? (
              <div onClick={()=>fileInputRef.current?.click()} style={{ border:"2px dashed #2a2a2a", borderRadius:10, padding:"36px 20px", textAlign:"center", cursor:"pointer", color:"#444" }}>
                <div style={{ fontSize:36, marginBottom:10 }}>📁</div>
                <div style={{ fontSize:13, marginBottom:4 }}>Cliquez pour importer une image</div>
                <div style={{ fontSize:11, color:"#333" }}>Photo chantier, plan, schéma, croquis...</div>
              </div>
            ) : (
              <div style={{ position:"relative" }}>
                <img src={schemaPreview} alt="schéma" style={{ width:"100%", borderRadius:8, maxHeight:280, objectFit:"contain", background:"#111" }} />
                <button onClick={()=>{ setSchemaImage(null); setSchemaPreview(null); fileInputRef.current.value=""; }} style={{ position:"absolute", top:8, right:8, background:"#ef444488", border:"none", borderRadius:6, color:"#fff", cursor:"pointer", padding:"4px 10px", fontSize:12 }}>✕ Changer</button>
              </div>
            )}
          </div>

          <div style={{ background:"#161616", border:"1px solid #1e1e1e", borderRadius:12, padding:20, marginBottom:16 }}>
            <h3 style={{ fontSize:12, fontWeight:700, color:"#10b981", marginBottom:12, marginTop:0 }}>🔧 Précisions (optionnel)</h3>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:11 }}>
              {METIERS.map(m=>(
                <button key={m} onClick={()=>setSchemaMetier(schemaMetier===m?"":m)} style={{ background:schemaMetier===m?"#f59e0b":"#0f0f0f", border:`1px solid ${schemaMetier===m?"#f59e0b":"#222"}`, borderRadius:20, padding:"5px 12px", color:schemaMetier===m?"#000":"#777", fontSize:12, cursor:"pointer" }}>{m}</button>
              ))}
            </div>
            <textarea value={schemaNotes} onChange={e=>setSchemaNotes(e.target.value)} placeholder="Informations supplémentaires (matériaux souhaités, contraintes, gamme...)" style={{ background:"#0f0f0f", border:"1px solid #2a2a2a", borderRadius:8, padding:"10px 12px", color:"#f0ede8", fontSize:13, outline:"none", width:"100%", boxSizing:"border-box", minHeight:68, resize:"vertical" }} />
          </div>

          <button onClick={generateFromSchema} disabled={isLoading||!schemaImage} style={{ background:isLoading||!schemaImage?"#1a1a1a":"linear-gradient(135deg,#7c3aed,#a855f7)", border:"none", borderRadius:10, padding:13, color:"#fff", fontWeight:700, cursor:schemaImage?"pointer":"not-allowed", fontSize:14, width:"100%", opacity:!schemaImage?0.4:1 }}>
            {isLoading ? "⏳ Analyse du schéma en cours..." : "🗺️ Analyser et générer le devis"}
          </button>
        </div>
      )}

      {/* PARAMÈTRES */}
      {mode==="settings" && (
        <div style={{ maxWidth:600, margin:"0 auto", padding:"28px 24px" }}>
          <h2 style={{ fontSize:18, fontWeight:700, marginBottom:4 }}>⚙️ Paramètres</h2>
          <p style={{ color:"#444", fontSize:12, marginBottom:22 }}>Données sauvegardées automatiquement.</p>
          <div style={CARD}>
            <h3 style={{ fontSize:13, fontWeight:700, color:"#f59e0b", marginBottom:14, marginTop:0 }}>👤 Votre profil</h3>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:9 }}>
              {[["nom","Nom / Entreprise","1/-1"],["siret","SIRET"],["tel","Téléphone"],["email","Email"]].map(([k,pl,col])=>(
                <input key={k} placeholder={pl} value={artisan[k]||""} onChange={e=>saveArtisan({...artisan,[k]:e.target.value})} style={{ ...I, gridColumn:col||"auto" }} />
              ))}
            </div>
          </div>
          <div style={CARD}>
            <h3 style={{ fontSize:13, fontWeight:700, color:"#10b981", marginBottom:4, marginTop:0 }}>💰 Mes tarifs personnalisés</h3>
            <p style={{ fontSize:11, color:"#444", marginBottom:12 }}>L'IA utilise vos tarifs en priorité pour les calculs.</p>
            {tarifs.map((t,i)=>(
              <div key={i} style={{ display:"flex", alignItems:"center", gap:10, background:"#111", borderRadius:8, padding:"8px 12px", marginBottom:7 }}>
                <span style={{ flex:1, fontSize:13 }}>{t.designation}</span>
                <span style={{ color:"#10b981", fontWeight:700, fontSize:13 }}>{t.prix} €/{t.unite}</span>
                <button onClick={()=>saveTarifs(tarifs.filter((_,j)=>j!==i))} style={{ background:"transparent", border:"none", color:"#ef4444", cursor:"pointer", fontSize:14 }}>✕</button>
              </div>
            ))}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 80px 80px 34px", gap:7, marginTop:10 }}>
              <input placeholder="Désignation" value={newTarif.designation} onChange={e=>setNewTarif(t=>({...t,designation:e.target.value}))} style={I} />
              <input placeholder="Prix €" type="number" value={newTarif.prix} onChange={e=>setNewTarif(t=>({...t,prix:e.target.value}))} style={I} />
              <select value={newTarif.unite} onChange={e=>setNewTarif(t=>({...t,unite:e.target.value}))} style={I}>{UNITES.map(u=><option key={u}>{u}</option>)}</select>
              <button onClick={()=>{ if(!newTarif.designation||!newTarif.prix) return; saveTarifs([...tarifs,{...newTarif}]); setNewTarif({designation:"",prix:"",unite:"m²"}); }} style={{ ...BTN("#10b981"), padding:"10px", fontSize:16, borderRadius:8 }}>+</button>
            </div>
          </div>
        </div>
      )}

      {/* HISTORIQUE */}
      {mode==="history" && (
        <div style={{ maxWidth:600, margin:"0 auto", padding:"28px 24px" }}>
          <h2 style={{ fontSize:18, fontWeight:700, marginBottom:4 }}>📁 Historique</h2>
          <p style={{ color:"#444", fontSize:12, marginBottom:22 }}>{historique.length} devis sauvegardé{historique.length!==1?"s":""}</p>
          {historique.length===0 && <div style={{ ...CARD, textAlign:"center", color:"#333", padding:40 }}>Aucun devis.<br/><span style={{ fontSize:11 }}>Exportez un devis en PDF pour le sauvegarder.</span></div>}
          {historique.map(h=>(
            <div key={h.id} onClick={()=>{ setDevis(h.devis); setDevisNum(h.id); setClient(h.client_info||{}); setMode("devis"); }} style={{ ...CARD, cursor:"pointer", display:"flex", alignItems:"center", gap:14, marginBottom:10 }}>
              <div style={{ width:40, height:40, borderRadius:9, background:"#f59e0b15", display:"flex", alignItems:"center", justifyContent:"center", fontSize:19, flexShrink:0 }}>📄</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700, fontSize:13 }}>{h.titre}</div>
                <div style={{ fontSize:11, color:"#555", marginTop:2 }}>{h.client||"—"} · {h.metier} · {h.date}</div>
              </div>
              <div style={{ fontWeight:800, color:"#f59e0b", fontSize:14 }}>{Number(h.total).toFixed(0)} €</div>
            </div>
          ))}
        </div>
      )}

      {/* CHAT */}
      {mode==="chat" && (
        <div style={{ maxWidth:680, margin:"0 auto", padding:"22px", display:"flex", flexDirection:"column", height:"calc(100vh - 62px)" }}>
          <div style={{ marginBottom:12 }}>
            <h2 style={{ fontSize:17, fontWeight:700, margin:0 }}>Chat libre</h2>
            <p style={{ color:"#444", fontSize:11, marginTop:3 }}>Décrivez vos travaux — mesures, matériaux, prestations</p>
          </div>
          <div style={{ flex:1, overflowY:"auto", display:"flex", flexDirection:"column", gap:9, paddingBottom:8 }}>
            {chatMessages.length===0 && (
              <div style={{ ...CARD, border:"1px solid #1a1a1a" }}>
                <p style={{ color:"#555", fontSize:12, margin:0, lineHeight:1.8 }}>
                  💡 <strong style={{ color:"#f59e0b" }}>Exemple :</strong><br/>
                  <em style={{ color:"#444" }}>"Je dois refaire la peinture d'un salon de 25m², 3 murs à 2m50 de haut + le plafond. Peinture mate blanc cassé en 2 couches."</em>
                </p>
              </div>
            )}
            {chatMessages.map((m,i)=>(
              <div key={i} style={{ display:"flex", justifyContent:m.role==="user"?"flex-end":"flex-start" }}>
                <div style={{ maxWidth:"80%", background:m.role==="user"?"linear-gradient(135deg,#f59e0b,#d97706)":"#161616", border:m.role==="user"?"none":"1px solid #1e1e1e", borderRadius:m.role==="user"?"13px 13px 4px 13px":"13px 13px 13px 4px", padding:"10px 14px", fontSize:13, lineHeight:1.6, color:m.role==="user"?"#000":"#ccc" }}>
                  {m.parsed?.message||m.content}
                  {m.parsed?.devis_pret && <div style={{ marginTop:7, background:"#f59e0b1a", border:"1px solid #f59e0b33", borderRadius:6, padding:"5px 9px", fontSize:11, color:"#f59e0b" }}>✅ Devis généré !</div>}
                </div>
              </div>
            ))}
            {isLoading && <div style={{ display:"flex", gap:4, padding:"10px 14px" }}>{[0,1,2].map(i=><div key={i} style={{ width:7, height:7, borderRadius:"50%", background:"#f59e0b", animation:"bounce 1s infinite", animationDelay:`${i*0.2}s` }} />)}</div>}
            <div ref={chatEndRef} />
          </div>
          {devis && <button onClick={()=>setMode("devis")} style={{ ...BTN(), width:"100%", padding:11, fontSize:13, marginBottom:9, borderRadius:9 }}>📄 Voir le devis généré →</button>}
          <div style={{ display:"flex", gap:8 }}>
            <input value={chatInput} onChange={e=>setChatInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendChat()} placeholder="Décrivez vos travaux, mesures, matériaux..." style={{ ...I, borderRadius:9, padding:"11px 14px" }} />
            <button title="Dicter" onClick={()=>{ if(isListening){ stopListening(); if(voiceInterim) setChatInput(c=>c+voiceInterim); } else { const SR=window.SpeechRecognition||window.webkitSpeechRecognition; if(!SR){showToast("Micro non supporté","#ef4444");return;} const r=new SR(); r.lang="fr-FR"; r.continuous=false; r.interimResults=false; r.onresult=e=>setChatInput(c=>c+e.results[0][0].transcript+" "); r.onstart=()=>setIsListening(true); r.onend=()=>setIsListening(false); r.start(); recognitionRef.current=r; }}} style={{ ...OUTLINE, borderRadius:9, padding:"11px 14px", color:isListening?"#ef4444":"#666", borderColor:isListening?"#ef4444":"#2a2a2a", fontSize:16 }}>{isListening?"⏹️":"🎙️"}</button>
            <button onClick={sendChat} disabled={isLoading||!chatInput.trim()} style={{ ...BTN(), borderRadius:9, padding:"11px 16px", opacity:isLoading||!chatInput.trim()?0.4:1 }}>→</button>
          </div>
        </div>
      )}

      {/* FORMULAIRE */}
      {mode==="form" && (
        <div style={{ maxWidth:620, margin:"0 auto", padding:"26px 24px" }}>
          <h2 style={{ fontSize:17, fontWeight:700, marginBottom:4 }}>Formulaire guidé</h2>
          <p style={{ color:"#444", fontSize:11, marginBottom:20 }}>Renseignez les infos chantier</p>
          <div style={CARD}>
            <h3 style={{ fontSize:12, fontWeight:700, color:"#3b82f6", marginBottom:12, marginTop:0 }}>🏠 Client</h3>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:9 }}>
              {[["nom","Nom du client","1/-1"],["adresse","Adresse chantier","1/-1"],["ville","Ville"],["email","Email client"]].map(([k,pl,col])=>(
                <input key={k} placeholder={pl} value={client[k]||""} onChange={e=>setClient(c=>({...c,[k]:e.target.value}))} style={{ ...I, gridColumn:col||"auto" }} />
              ))}
            </div>
          </div>
          <div style={CARD}>
            <h3 style={{ fontSize:12, fontWeight:700, color:"#10b981", marginBottom:12, marginTop:0 }}>🔧 Type de travaux</h3>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:11 }}>
              {METIERS.map(m=>(
                <button key={m} onClick={()=>setFormData(f=>({...f,metier:m}))} style={{ background:formData.metier===m?"#f59e0b":"#0f0f0f", border:`1px solid ${formData.metier===m?"#f59e0b":"#222"}`, borderRadius:20, padding:"5px 12px", color:formData.metier===m?"#000":"#777", fontSize:12, cursor:"pointer", fontWeight:formData.metier===m?700:400 }}>{m}</button>
              ))}
            </div>
            <div style={{ display:"flex", gap:8, marginBottom:11 }}>
              {[["renovation","🏗️ Rénovation (TVA 10%)"],["neuf","🏠 Neuf (TVA 20%)"]].map(([v,l])=>(
                <button key={v} onClick={()=>setFormData(f=>({...f,typeChantier:v}))} style={{ flex:1, background:formData.typeChantier===v?"#162016":"#0f0f0f", border:`1px solid ${formData.typeChantier===v?"#10b981":"#222"}`, borderRadius:8, padding:9, color:formData.typeChantier===v?"#10b981":"#555", fontSize:12, cursor:"pointer", fontWeight:formData.typeChantier===v?700:400 }}>{l}</button>
              ))}
            </div>
            <textarea value={formData.description} onChange={e=>setFormData(f=>({...f,description:e.target.value}))} placeholder="Description générale des travaux..." style={{ ...I, minHeight:68, resize:"vertical" }} />
          </div>
          <div style={CARD}>
            <h3 style={{ fontSize:12, fontWeight:700, color:"#a855f7", marginBottom:12, marginTop:0 }}>📏 Mesures & prestations</h3>
            {formData.lignes.map((ligne,i)=>(
              <div key={i} style={{ display:"grid", gridTemplateColumns:"1fr 70px 80px 1fr 26px", gap:6, marginBottom:7 }}>
                <input placeholder="Désignation" value={ligne.designation} onChange={e=>updateLigne(i,"designation",e.target.value)} style={I} />
                <input placeholder="Qté" type="number" value={ligne.quantite} onChange={e=>updateLigne(i,"quantite",e.target.value)} style={I} />
                <select value={ligne.unite} onChange={e=>updateLigne(i,"unite",e.target.value)} style={I}>{UNITES.map(u=><option key={u}>{u}</option>)}</select>
                <input placeholder="Détails (matériau...)" value={ligne.details} onChange={e=>updateLigne(i,"details",e.target.value)} style={I} />
                <button onClick={()=>removeLigne(i)} style={{ background:"#1a0a0a", border:"none", borderRadius:6, color:"#ef4444", cursor:"pointer", fontSize:12 }}>✕</button>
              </div>
            ))}
            <button onClick={addLigne} style={{ background:"transparent", border:"1px dashed #222", borderRadius:8, padding:"6px 14px", color:"#444", cursor:"pointer", fontSize:11, width:"100%", marginTop:3 }}>+ Ajouter une ligne</button>
          </div>
          <button onClick={generateFromForm} disabled={isLoading||!formData.metier||!formData.description} style={{ ...BTN(), width:"100%", padding:12, fontSize:14, borderRadius:10, opacity:isLoading||!formData.metier||!formData.description?0.4:1 }}>
            {isLoading?"⏳ Génération en cours...":"⚡ Générer le devis"}
          </button>
        </div>
      )}

      {/* DEVIS */}
      {mode==="devis" && devis && (
        <div style={{ maxWidth:720, margin:"0 auto", padding:"22px" }}>
          <div style={{ display:"flex", gap:9, marginBottom:18, flexWrap:"wrap" }}>
            <button onClick={handlePDF} style={{ ...BTN(), display:"flex", alignItems:"center", gap:6 }}>🖨️ Exporter PDF</button>
            <button onClick={handleEmail} style={{ ...BTN("#3b82f6"), display:"flex", alignItems:"center", gap:6 }}>💌 Envoyer email</button>
            <button onClick={()=>saveToHistory(devis,devisNum,client)} style={{ ...BTN("#10b981"), display:"flex", alignItems:"center", gap:6 }}>💾 Sauvegarder</button>
            {chatMessages.length>0 && <button onClick={()=>setMode("chat")} style={OUTLINE}>← Chat</button>}
          </div>

          {/* Infos rapides */}
          <div style={{ ...CARD, display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:10, color:"#444", fontWeight:700, textTransform:"uppercase", marginBottom:8 }}>Client</div>
              {[["nom","Nom client"],["adresse","Adresse"],["ville","Ville"],["email","Email"]].map(([k,pl])=>(
                <input key={k} placeholder={pl} value={client[k]||""} onChange={e=>setClient(c=>({...c,[k]:e.target.value}))} style={{ ...I, marginBottom:7 }} />
              ))}
            </div>
            <div>
              <div style={{ fontSize:10, color:"#444", fontWeight:700, textTransform:"uppercase", marginBottom:8 }}>Artisan</div>
              {[["nom","Votre entreprise"],["siret","SIRET"],["tel","Téléphone"],["email","Email"]].map(([k,pl])=>(
                <input key={k} placeholder={pl} value={artisan[k]||""} onChange={e=>saveArtisan({...artisan,[k]:e.target.value})} style={{ ...I, marginBottom:7 }} />
              ))}
            </div>
          </div>

          {/* Document blanc */}
          <div style={{ background:"#fff", borderRadius:12, color:"#111", padding:"30px 34px", fontFamily:"'Segoe UI',sans-serif" }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:26 }}>
              <div>
                <div style={{ fontWeight:800, fontSize:19, marginBottom:3 }}>{artisan.nom||"Votre entreprise"}</div>
                {artisan.siret && <div style={{ fontSize:11, color:"#777" }}>SIRET : {artisan.siret}</div>}
                {artisan.tel && <div style={{ fontSize:11, color:"#777" }}>Tél : {artisan.tel}</div>}
                {artisan.email && <div style={{ fontSize:11, color:"#777" }}>{artisan.email}</div>}
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ background:"#f59e0b", color:"#000", fontWeight:800, fontSize:17, padding:"7px 14px", borderRadius:8, marginBottom:5 }}>DEVIS</div>
                <div style={{ fontSize:11, color:"#777" }}>N° {devisNum}</div>
                <div style={{ fontSize:11, color:"#777" }}>Date : {todayFr()}</div>
                <div style={{ fontSize:11, color:"#777" }}>Valable : {devis.validite}</div>
              </div>
            </div>
            <div style={{ background:"#f5f5f5", borderRadius:8, padding:"12px 14px", marginBottom:18 }}>
              <div style={{ fontSize:9, fontWeight:700, color:"#aaa", textTransform:"uppercase", marginBottom:4 }}>Client</div>
              <div style={{ fontWeight:600, fontSize:14 }}>{client.nom||"—"}</div>
              {client.adresse && <div style={{ fontSize:12, color:"#555" }}>{client.adresse}</div>}
              {client.ville && <div style={{ fontSize:12, color:"#555" }}>{client.ville}</div>}
            </div>
            <div style={{ marginBottom:16 }}>
              <strong style={{ fontSize:13 }}>Objet :</strong> {devis.titre}<br/>
              <span style={{ fontSize:12, color:"#666" }}>{devis.description_travaux}</span><br/>
              <span style={{ fontSize:11, color:"#aaa" }}>Durée estimée : {devis.duree_estimee}</span>
            </div>
            <table style={{ width:"100%", borderCollapse:"collapse", marginBottom:16 }}>
              <thead>
                <tr style={{ background:"#111", color:"#fff" }}>
                  {["Désignation","Qté","Unité","P.U. HT","Total HT"].map((h,i)=>(
                    <th key={h} style={{ padding:"8px 10px", textAlign:i===0?"left":"right", fontSize:10, fontWeight:700 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {devis.lignes.map((l,i)=>(
                  <tr key={i} style={{ borderBottom:"1px solid #eee", background:i%2===0?"#fff":"#fafafa" }}>
                    <td style={{ padding:"8px 10px", fontSize:12 }}>{l.designation}</td>
                    <td style={{ padding:"8px 10px", fontSize:12, textAlign:"right" }}>{l.quantite}</td>
                    <td style={{ padding:"8px 10px", fontSize:12, textAlign:"right" }}>{l.unite}</td>
                    <td style={{ padding:"8px 10px", fontSize:12, textAlign:"right" }}>{Number(l.prix_unitaire).toFixed(2)} €</td>
                    <td style={{ padding:"8px 10px", fontSize:12, textAlign:"right", fontWeight:700 }}>{Number(l.total).toFixed(2)} €</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:26 }}>
              <div style={{ width:240 }}>
                {[["Sous-total HT",`${Number(devis.sous_total_ht).toFixed(2)} €`],[`TVA ${devis.tva_taux}%`,`${Number(devis.tva_montant).toFixed(2)} €`]].map(([l,v])=>(
                  <div key={l} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", fontSize:12, color:"#666", borderBottom:"1px solid #eee" }}><span>{l}</span><span>{v}</span></div>
                ))}
                <div style={{ display:"flex", justifyContent:"space-between", padding:"9px 0", fontWeight:800, fontSize:14, borderTop:"2px solid #111", marginTop:3 }}>
                  <span>TOTAL TTC</span><span style={{ color:"#d97706" }}>{Number(devis.total_ttc).toFixed(2)} €</span>
                </div>
              </div>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", paddingTop:18, borderTop:"1px solid #eee" }}>
              <div style={{ fontSize:11, color:"#aaa" }}>Signature de l'artisan :<div style={{ width:150, borderTop:"1px solid #ddd", marginTop:44 }} /></div>
              <div style={{ fontSize:11, color:"#aaa", textAlign:"center" }}>Bon pour accord :<div style={{ fontSize:10, color:"#ccc", marginBottom:32 }}>Date + "Lu et approuvé"</div><div style={{ width:170, borderTop:"1px solid #ddd", margin:"0 auto" }} /></div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes bounce{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-6px);opacity:1}}
        @keyframes voiceBar{0%,100%{height:6px;opacity:.4}50%{height:22px;opacity:1}}
        input::placeholder,textarea::placeholder{color:#2e2e2e}
        select option{background:#1a1a1a;color:#f0ede8}
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#0a0a0a}::-webkit-scrollbar-thumb{background:#222;border-radius:2px}
      `}</style>
    </div>
  );
}


export default function Home() {
  return (
    <>
      <Head>
        <title>DevisIA — Agent devis pour artisans</title>
        <meta name="description" content="Générez vos devis professionnels en 2 minutes grâce à l'IA" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <AgentDevis />
    </>
  );
}
