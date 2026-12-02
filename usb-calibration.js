(() => {
  "use strict";
  const supported = new Map([[0x05c4,"Sony DualShock 4 V1"],[0x09cc,"Sony DualShock 4 V2"],[0x0ce6,"Sony DualSense"]]);
  const panel=document.getElementById("usbCalibration"); if(!panel)return;
  const connectButton=document.getElementById("usbConnectButton"), disconnectButton=document.getElementById("usbDisconnectButton");
  const title=document.getElementById("usbDeviceTitle"), detail=document.getElementById("usbDeviceDetail"), state=document.getElementById("usbDeviceState");
  const live=document.getElementById("usbLiveReadout"), rangeReadout=document.getElementById("usbRangeReadout"), resetButton=document.getElementById("usbRangeReset");
  let device=null, observed=0;
  const names=["Stick izq. X","Stick izq. Y","Stick der. X","Stick der. Y"];
  let ranges;
  function resetRanges(){ranges=names.map(()=>({min:255,max:0}));observed=0;if(rangeReadout)rangeReadout.textContent="Recorrido observado: todavía sin mediciones.";}
  resetRanges();
  function handleInputReport(event){
    if(!device||event.device!==device||device.productId===0x0ce6)return;
    if(event.reportId!==0x01||event.data.byteLength<9)return;
    const d=event.data, values=[d.getUint8(0),d.getUint8(1),d.getUint8(2),d.getUint8(3)];
    const triggers=[d.getUint8(7),d.getUint8(8)];
    if(live)live.textContent="Stick izq. X "+values[0]+" · Y "+values[1]+" | Stick der. X "+values[2]+" · Y "+values[3]+" | Gatillos L2 "+triggers[0]+" · R2 "+triggers[1]+" (USB 0–255)";
    values.forEach((value,index)=>{ranges[index].min=Math.min(ranges[index].min,value);ranges[index].max=Math.max(ranges[index].max,value);});
    observed++;
    if(rangeReadout)rangeReadout.textContent="Mín./máx. observados — "+names.map((name,i)=>name+": "+ranges[i].min+"–"+ranges[i].max).join(" | ")+" · "+observed+" lecturas";
  }
  function showState(message,kind=""){state.textContent=message;state.className=kind;}
  function describe(d){title.textContent=supported.get(d.productId)||"Modelo Sony no habilitado";detail.textContent="USB Sony · VID "+d.vendorId.toString(16).padStart(4,"0").toUpperCase()+" · PID "+d.productId.toString(16).padStart(4,"0").toUpperCase();}
  async function disconnect(){
    if(device){try{device.removeEventListener("inputreport",handleInputReport);if(device.opened)await device.close();}catch(_){}}
    device=null;if(live)live.textContent="Sin datos entrantes.";resetRanges();
    connectButton.disabled=!("hid"in navigator);disconnectButton.hidden=true;
    title.textContent="Ningún mando seleccionado";detail.textContent="Conectá un DualShock 4 o DualSense por USB de datos.";showState("Esperando conexión");
  }
  connectButton.addEventListener("click",async()=>{
    if(!window.isSecureContext||!navigator.hid){showState("WebHID no está disponible. Abrí el Tester desde Chrome o Edge actualizado en una computadora y mediante HTTPS.","usb-status-error");return;}
    connectButton.disabled=true;showState("Esperando que selecciones el mando…");
    try{
      const devices=await navigator.hid.requestDevice({filters:[{vendorId:0x054c,productId:0x05c4},{vendorId:0x054c,productId:0x09cc},{vendorId:0x054c,productId:0x0ce6}]});
      if(!devices.length){showState("No se seleccionó ningún mando.");connectButton.disabled=false;return;}
      const selected=devices[0];
      if(!supported.has(selected.productId)||selected.vendorId!==0x054c){showState("El dispositivo seleccionado no es un modelo compatible.","usb-status-error");connectButton.disabled=false;return;}
      if(device){device.removeEventListener("inputreport",handleInputReport);if(device.opened)await device.close();}
      device=selected;resetRanges();device.addEventListener("inputreport",handleInputReport);await device.open();describe(device);
      showState("Conexión USB establecida. Lectura pasiva; no se modificó ningún dato del mando.","usb-status-ok");disconnectButton.hidden=false;
    }catch(error){showState(error&&error.name==="NotAllowedError"?"Conexión cancelada. No se realizó ningún cambio.":"No se pudo abrir el mando: "+(error.message||"error de conexión"),"usb-status-error");connectButton.disabled=false;}
  });
  disconnectButton.addEventListener("click",disconnect);
  resetButton.addEventListener("click",resetRanges);
  if("hid"in navigator){navigator.hid.addEventListener("disconnect",event=>{if(device&&event.device===device){device.removeEventListener("inputreport",handleInputReport);device=null;connectButton.disabled=false;disconnectButton.hidden=true;title.textContent="Mando desconectado";detail.textContent="Conectá nuevamente el mando por USB.";if(live)live.textContent="Sin datos entrantes.";resetRanges();showState("Se perdió la conexión.");}});}
  else{connectButton.disabled=true;showState("WebHID no está disponible en este navegador.","usb-status-error");}
})();