export async function synthesize(text){
  const region=process.env.AZURE_SPEECH_REGION;
  const key=process.env.AZURE_SPEECH_KEY;
  if(!key||!/^[a-z0-9-]+$/.test(region||'')) return null;
  const escaped=text.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  const response=await fetch('https://'+region+'.tts.speech.microsoft.com/cognitiveservices/v1',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml',
      'X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'Michimon'},
    body:'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ja-JP"><voice name="ja-JP-NanamiNeural">'+escaped+'</voice></speak>'
  });
  if(!response.ok) return null;
  return 'data:audio/mpeg;base64,'+Buffer.from(await response.arrayBuffer()).toString('base64');
}
