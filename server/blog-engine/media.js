import {error,trim} from './core.js';
export function validateCover(m){
 const mime=m?.mimeType||m?.content_type,b64=m?.data||m?.data_base64;
 if(!['image/png','image/jpeg','image/webp'].includes(mime)||typeof b64!=='string'||b64.length<64||b64.length>3400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(b64))throw error(502,'Imagem inválida ou acima do limite de armazenamento.');
 const bytes=Buffer.from(b64,'base64');
 const ok=mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
 if(!ok)throw error(502,'O formato da imagem não corresponde ao conteúdo.');
 return {content_type:mime,data_base64:b64};
}
export async function requestCover(article,{env=process.env,fetcher=fetch}={}){
 const key=env.FIGUEIRA_BLOG_GEMINI_API_KEY||env.GEMINI_API_KEY;
 if(!key)throw error(503,'Provedor de imagens não configurado.');
 const model=env.FIGUEIRA_BLOG_IMAGE_MODEL||'gemini-2.5-flash-image';
 if(!/^gemini-[a-z0-9.-]+$/i.test(model))throw error(503,'Modelo de imagens inválido.');
 const prompt=['Crie uma fotografia editorial conceitual horizontal, proporção 16:9, para artigo de uma assessoria de marketing brasileira. Estética premium e realista, paleta neutra preto cinza branco com detalhes vermelhos, composição simples, sem texto, sem logotipos, sem números fictícios, sem marcas de terceiros, sem promessa de resultado. Ilustre este tema sem inventar acontecimentos:',trim(article.title,180),trim(article.excerpt,500)].join('\n');
 const r=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseModalities:['IMAGE'],imageConfig:{aspectRatio:'16:9'}}}),signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw error(502,'Gerador de imagens Gemini HTTP '+r.status);
 const d=await r.json(),m=(d.candidates||[]).flatMap(c=>c.content?.parts||[]).map(p=>p.inlineData).find(x=>x?.data);
 return {...validateCover(m),alt_text:trim('Ilustração editorial sobre '+article.title,240),provider:model};
}
