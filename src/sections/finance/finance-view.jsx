'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Alert, Box, Button, Card, CardContent, Chip, Grid, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { DashboardContent } from 'src/layouts/dashboard';
import { useAuthContext } from 'src/auth/hooks';
import { AppAreaInstalled } from 'src/sections/overview/app/app-area-installed';

const config = {
  overview: ['Finance overview','Monitor collections, refunds and financial performance.'],
  transactions: ['Transactions','Review payment records returned by ModemPay.'],
  earnings: ['Mechanic earnings','Review service earnings, commissions and outstanding balances.'],
  payouts: ['Payouts','Monitor mechanic disbursements and settlement status.'],
  refunds: ['Refunds','Review refund requests and payment reversals.'],
  invoices: ['Invoices','Review customer invoices and payment status.'],
};
const columns = {
  transactions:['Reference','Status','Amount (raw)','Currency','Created'],
  earnings:['Mechanic','Completed services','Gross earnings','Adjustments','Paid','Outstanding'],
  payouts:['Reference','Mechanic','Amount','Status','Date'],
  refunds:['Reference','Service request','Amount','Status','Date'],
  invoices:['Invoice','Customer','Amount','Status','Issued'],
};
const pending = {earnings:'Supabase service and earnings schema required.',payouts:'Transfer history and mechanic payout mapping required.',refunds:'Refund records and status mapping required.',invoices:'Invoice source and service request mapping required.'};
export function FinanceView({section='overview'}) {
  const {user}=useAuthContext();
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('all');
  const enabled=['overview','transactions'].includes(section);
  const {data,error,isLoading,mutate}=useSWR(enabled && user?.accessToken ? ['/api/finance/records',user.accessToken] : null,async ([url,token])=>{const res=await fetch(url,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});const body=await res.json();if(!res.ok)throw new Error(body.error || 'Request failed');return body;},{refreshInterval:900000,revalidateOnFocus:false});
  const records=data?.records ?? [];
  const statuses=[...new Set(records.map(r=>r.status).filter(Boolean))];
  const filtered=records.filter(r=>(status==='all'||r.status===status)&&[r.id,r.reference,r.status,r.currency].some(v=>String(v??'').toLowerCase().includes(search.toLowerCase())));
  const year=new Date().getFullYear();
  return <DashboardContent maxWidth="xl"><Stack spacing={3}>
    <Stack direction="row" alignItems="center" justifyContent="space-between"><Box><Typography variant="h4">{config[section][0]}</Typography><Typography color="text.secondary">{config[section][1]}</Typography></Box>{enabled&&<Button variant="outlined" onClick={()=>mutate()} disabled={isLoading}>Refresh</Button>}</Stack>
    {data&&<Alert severity="info">{data.mode==='test'?'Test mode. ':''}{data.coverage}</Alert>}
    {error&&<Alert severity="error">{error.message}</Alert>}
    {section==='overview'?<><Grid container spacing={3}>{['Gross collections','Refunds','Platform revenue','Available balance'].map(label=><Grid key={label} size={{xs:12,sm:6,md:3}}><Card><CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h4">—</Typography><Typography variant="caption">Awaiting verified data</Typography></CardContent></Card></Grid>)}</Grid><Alert severity="info">Revenue chart layout preview only. No financial totals are calculated until transaction units, statuses and pagination are verified.</Alert><AppAreaInstalled title="Revenue overview" subheader="Gross collections vs refunds · layout preview" height={480} currency="GMD" unavailable chart={{years:Array.from({length:Math.max(1,year-2026+1)},(_,i)=>String(2026+i)),series:[]}}/><Card><CardContent><Typography variant="h6">Transaction API</Typography><Typography>{isLoading?'Loading…':data?`${records.length} records returned on current API page`:'Not available'}</Typography></CardContent></Card></>:<Card><CardContent><Stack spacing={2}>
    {section==='transactions'?<Stack direction={{xs:'column',sm:'row'}} spacing={2}><TextField label="Search reference or status" value={search} onChange={e=>setSearch(e.target.value)} fullWidth/><TextField select label="Status" value={status} onChange={e=>setStatus(e.target.value)} sx={{minWidth:180}}><MenuItem value="all">All statuses</MenuItem>{statuses.map(s=><MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField></Stack>:<Alert severity="info">{pending[section]} No financial actions are enabled.</Alert>}
    <TableContainer><Table><TableHead><TableRow>{columns[section].map(c=><TableCell key={c}>{c}</TableCell>)}</TableRow></TableHead><TableBody>{section==='transactions'&&filtered.map((r,i)=><TableRow key={`${r.id??r.reference}-${i}`}><TableCell>{r.reference??r.id??'—'}</TableCell><TableCell><Chip size="small" label={r.status??'Unknown'}/></TableCell><TableCell>{r.amount??'—'}</TableCell><TableCell>{r.currency??'—'}</TableCell><TableCell>{r.date??'—'}</TableCell></TableRow>)}{(section!=='transactions'||!filtered.length)&&<TableRow><TableCell colSpan={columns[section].length} align="center">{section!=='transactions'?'Data source not connected':isLoading?'Loading…':error?'Unable to load records':!data?'Awaiting data': 'No matching records on this page'}</TableCell></TableRow>}</TableBody></Table></TableContainer>
    </Stack></CardContent></Card>}
  </Stack></DashboardContent>;
}
