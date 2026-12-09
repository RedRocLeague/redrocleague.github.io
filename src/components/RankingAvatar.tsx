import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import '../styles/HallOfFame.css'
export function useRankingAvatars(){
 const [avatars,setAvatars]=useState<Record<string,string>>({})
 useEffect(()=>{let active=true;async function load(){try{const paths:{player_id:string;avatar_path:string}[]=[];for(let i=0;;i+=500){const r=await supabase.from('v_public_ranking_avatars').select('player_id,avatar_path').order('player_id').range(i,i+499);if(r.error)throw r.error;paths.push(...(r.data??[]));if((r.data??[]).length<500)break}if(!paths.length){if(active)setAvatars({});return}const result=await supabase.storage.from('player-avatars').createSignedUrls([...new Set(paths.map(p=>p.avatar_path))],3600);if(result.error)throw result.error;const urls=new Map(result.data.map(p=>[p.path,p.signedUrl]));if(active)setAvatars(Object.fromEntries(paths.map(p=>[p.player_id,urls.get(p.avatar_path)??''])))}catch(e){console.warn('Ranking avatars',e)}}void load();const timer=window.setInterval(()=>void load(),120000);return()=>{active=false;window.clearInterval(timer)}},[])
 return avatars
}
export function RankingAvatar({name,url}:{name:string;url?:string}){const [failed,setFailed]=useState('');return <span className="rr-hof-avatar">{url&&failed!==url?<img src={url} alt="" onError={()=>setFailed(url)}/>:name.slice(0,2).toUpperCase()}</span>}
