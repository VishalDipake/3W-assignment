const base=(import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/,'');
export async function api(path,{token,method='GET',body,signal}={}){
  const response=await fetch(base+path,{method,signal,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(result.error || 'Request failed. Please try again.');error.status=response.status;throw error;}
  return result;
}
