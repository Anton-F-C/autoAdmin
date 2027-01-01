'use client';
import useSWR from 'swr';
import { useAuthContext } from 'src/auth/hooks';
import { supabase } from 'src/lib/supabase';
export async function api(path,{method='GET',body,userId}={}){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session||session.user.id!==userId)throw Error('Sign in again.');
 const headers={Authorization:'Bearer '+session.access_token};
 if(body!==undefined&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
 const res=await fetch(path,{method,headers,body,cache:'no-store'});
 const json=await res.json();if(!res.ok)throw Error(json.error||'Request failed.');return json;
}
export function useWorkspace(path){
 const {user}=useAuthContext();
 const swr=useSWR(user?.id&&path?[path,user.id,user.role]:null,([p,userId])=>api(p,{userId}),{shouldRetryOnError:false,revalidateOnFocus:false});
 return {...swr,user,call:(p,options={})=>api(p,{...options,userId:user?.id})};
}
