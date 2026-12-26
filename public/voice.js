const meter=v=>document.documentElement.style.setProperty('--v',v);
// WebRTC ke OpenAI Realtime; interupsi ditangani server VAD.
export async function connect({headers,onEvent,onState}){
 const pc=new RTCPeerConnection(),audio=new Audio(),ctx=new AudioContext();
 let mic,raf;
 const close=()=>{cancelAnimationFrame(raf);meter(0);mic?.getTracks().forEach(t=>t.stop());pc.close();if(ctx.state!=='closed')ctx.close()};
 try{
  audio.autoplay=true;
  mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
  pc.addTrack(mic.getTracks()[0],mic);
  const watch=stream=>{const a=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(a);return a};
  const nodes=[watch(mic)],buf=new Uint8Array(1024);
  const draw=()=>{meter(Math.min(1,Math.max(...nodes.map(a=>{a.getByteTimeDomainData(buf);return Math.max(...buf)-128}))/64));raf=requestAnimationFrame(draw)};draw();
  pc.ontrack=e=>{audio.srcObject=e.streams[0];nodes.push(watch(e.streams[0]))};
  pc.onconnectionstatechange=()=>onState(pc.connectionState);
  const dc=pc.createDataChannel('oai-events');
  const send=o=>dc.readyState==='open'&&dc.send(JSON.stringify(o));
  dc.onmessage=e=>onEvent(JSON.parse(e.data),send);
  dc.onopen=()=>send({type:'response.create'});
  await pc.setLocalDescription(await pc.createOffer());
  const r=await fetch('/api/realtime',{method:'POST',headers:{...headers(),'Content-Type':'application/sdp'},body:pc.localDescription.sdp});
  if(!r.ok)throw new Error((await r.json()).error);
  await pc.setRemoteDescription({type:'answer',sdp:await r.text()});
  return {close,send};
 }catch(e){close();throw e}
}
