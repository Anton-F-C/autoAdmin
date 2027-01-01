'use client';
import {useMemo,useState} from 'react';
import useSWR from 'swr';
import {Alert,Card,CardHeader,Stack,TextField,MenuItem,Typography} from '@mui/material';
import {useAuthContext} from 'src/auth/hooks';
import {Chart,useChart} from 'src/components/chart';
import {staffFetcher} from 'src/sections/analytics/staff-fetch';
import {localDay,makeBuckets,GRANULARITIES} from 'src/utils/analytics/growth';
import {minor,major} from 'src/utils/finance/calculations';

export const gmd=v=>v==null?'—':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GMD'}).format(v);
export function useFinance(section='overview') {
  const {user}=useAuthContext();
  const allowed=['owner','admin'].includes(user?.role);
  return useSWR(allowed&&user?.id?['/api/finance/records?section='+section,user.id,user.role]:null,staffFetcher,{refreshInterval:120000,revalidateOnFocus:false});
}
export function FinanceRevenueChart({height=450}) {
  const {data,error,isLoading}=useFinance();
  const [granularity,setGranularity]=useState('month');
  const zone='Africa/Banjul';
  const today=localDay(Date.now(),zone);
  const [date,setDate]=useState(today);
  const windows=useMemo(()=>{try{return makeBuckets({granularity,date,zone}).windows;}catch{return [];}},[granularity,date]);
  const series=useMemo(()=>{
    const records=data?.source?.records??[];
    const start=Math.min(...records.map(r=>Date.parse(r.date)).filter(Number.isFinite));
    return windows.map(w=>{
      if(w.end<=start)return null;
      return major(records.filter(r=>Date.parse(r.date)>=w.start&&Date.parse(r.date)<w.end).reduce((sum,r)=>sum+(minor(r.amount)??0n),0n));
    });
  },[data,windows]);
  const options=useChart({chart:{toolbar:{show:false}},stroke:{curve:'straight',width:3},markers:{size:3},
    xaxis:{categories:windows.map(w=>w.label),labels:{rotate:-45,hideOverlappingLabels:true}},yaxis:{min:0,labels:{formatter:gmd}},
    tooltip:{x:{formatter:(_,o)=>windows[o?.dataPointIndex]?.title??''},y:{formatter:gmd}},legend:{show:false}});
  return <Card><CardHeader title="Gross collections" subheader="Verified ModemPay receipts · Africa/Banjul"/>
    <Stack spacing={2} sx={{p:3}}>
      <Stack direction={{xs:'column',sm:'row'}} spacing={2} sx={{flexWrap:"wrap"}}>
        <TextField select size="small" label="Interval" value={granularity} onChange={e=>setGranularity(e.target.value)} sx={{minWidth:145}}>{GRANULARITIES.map(g=><MenuItem key={g} value={g}>{g[0].toUpperCase()+g.slice(1)}</MenuItem>)}</TextField>
        <TextField size="small" type="date" label="Through date" slotProps={{inputLabel:{shrink:true},htmlInput:{min:'2026-01-01',max:today}}} value={date} onChange={e=>setDate(e.target.value)}/>
      </Stack>
      {error||!data?.source?.available?<Alert severity="info">{isLoading?'Loading verified receipts…':'Verified receipt history unavailable.'}</Alert>:!data.source.records.length?<Alert severity="info">No verified payments recorded yet in {data.mode} mode.</Alert>:!windows.length?<Alert severity="warning">Choose a valid reporting date.</Alert>:<Chart type="line" series={[{name:'Gross collections',data:series}]} options={options} sx={{height}}/>}
      <Typography variant="caption" color="text.secondary">Gross receipts are not profit. Refund timing and processing costs are not yet reconciled; the chart deliberately omits the refund line rather than showing a false zero.</Typography>
    </Stack>
  </Card>;
}
