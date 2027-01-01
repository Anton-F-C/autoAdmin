'use client';
import { useState } from 'react';
import useSWR from 'swr';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import { StatusChip } from './status-chip';
import Grid from '@mui/material/Grid';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TablePagination from '@mui/material/TablePagination';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { GrowthCharts } from 'src/sections/analytics/growth-charts';
import { DashboardContent } from 'src/layouts/dashboard';
import { useAuthContext } from 'src/auth/hooks';
import { hasPermission, PERMISSIONS } from 'src/auth/roles';
import { supabase } from 'src/lib/supabase';

const date = v => v && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleString() : '—';
const money = (v,currency) => { if (typeof v !== 'number' || !Number.isFinite(v) || !currency) return '—'; try { return new Intl.NumberFormat('en-GM', {style:'currency',currency}).format(v); } catch { return '—'; } };
const display = v => v ?? '—';
const fetcher = async ([url, id]) => {
  const {data:{session}} = await supabase.auth.getSession();
  if (!session || session.user.id !== id) throw new Error('Sign in again to continue.');
  const response = await fetch(url,{headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store'});
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Unable to load records.');
  return body;
};
const passengerColumns = [['Passenger','name'],['Joined','createdAt'],['Requests','requestCount'],['Last request','lastRequestAt']];
const requestColumns = [['Reference','reference'],['Passenger','passenger'],['Mechanic','mechanic'],['Service','service'],['Status','status'],['Price','amount'],['Rating','rating'],['Payment','paymentStatus'],['Refund','refundStatus'],['Created','createdAt']];
const serviceColumns = [['Service','name'],['Category','category'],['Base price','amount'],['Status','status'],['Created','createdAt']];
const passengerMetrics = [['Registered passengers','registered'],['New passengers (30 days)','new30d'],['Passengers requesting service (30 days)','active30d'],['Passengers with 2+ requests (30 days)','repeat30d']];
const requestMetrics = [['Requests (30 days)','total30d'],['Outstanding requests','open'],['Completed (30 days)','completed30d'],['Cancelled (30 days)','cancelled30d'],['Completion rate (30-day creation cohort)','completionRate30d'],['Avg. recorded response (30-day cohort)','responseMinutes30d']];
function metricValue(key,v){if(typeof v !== 'number' || !Number.isFinite(v)) return '—'; return key==='completionRate30d'?`${v.toFixed(1)}%`:key==='responseMinutes30d'?`${v.toFixed(1)} min`:v.toLocaleString();}

export function OperationsView({section,mode}) {
 const {user} = useAuthContext();
 const passenger = section === 'passengers';
 const catalog = mode === 'services';
 const chat = mode === 'chat';
 const overview = mode === 'overview';
 const title = overview ? (passenger?'Passengers overview':'Service requests overview') : ({roster:'Passenger roster',chat:'Passenger chat',history:'Service request history',services:'Services'})[mode];
 const [query,setQuery] = useState('');
 const [status,setStatus] = useState('all');
 const [payment,setPayment] = useState('all');
 const [refund,setRefund] = useState('all');
 const [page,setPage] = useState(0);
 const [size,setSize] = useState(10);
 const [draft,setDraft] = useState('');
 const {data,error,isLoading,mutate} = useSWR(user?.id && !chat ? [`/api/${section}/records`,user.id,user.role]:null,fetcher,{refreshInterval:60000,revalidateOnFocus:true});
 const ready = data?.available === true && !error;
 const rows = ready ? (catalog?data.services:data.records) ?? [] : [];
 const canFinance = hasPermission(user?.role,PERMISSIONS.VIEW_FINANCE);
 const columns = (catalog?serviceColumns:passenger?passengerColumns:requestColumns).filter(([,key])=>canFinance || !['amount','paymentStatus','refundStatus'].includes(key));
 const metrics = passenger?passengerMetrics:requestMetrics;
 const options = key => [...new Set(rows.map(r=>r[key]).filter(v=>typeof v==='string' && v))].sort();
 const filtered = rows.filter(r=>columns.some(([,key])=>String(r[key]??'').toLowerCase().includes(query.trim().toLowerCase())) && (status==='all'||r.status===status) && (!canFinance||payment==='all'||r.paymentStatus===payment) && (!canFinance||refund==='all'||r.refundStatus===refund));
 const safePage = Math.min(page,Math.max(0,Math.ceil(filtered.length/size)-1));
 const canSend = hasPermission(user?.role,PERMISSIONS.SEND_MESSAGES);
 const canManage = hasPermission(user?.role,PERMISSIONS.MANAGE_SERVICES);
 const filter = (label,key,value,setter) => <TextField select label={label} value={value} onChange={e=>{setter(e.target.value);setPage(0);}} sx={{minWidth:150}}><MenuItem value="all">All</MenuItem>{[...new Set([...options(key),...(value==='all'?[]:[value])])].map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField>;
 return <DashboardContent maxWidth="xl"><Stack spacing={3}>
 <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}><Box><Typography variant="h4">{title}</Typography><Typography color="text.secondary">{passenger?'Monitor passenger activity and customer support.':'Monitor service delivery and the service catalog.'}</Typography></Box>{!chat && <Button variant="outlined" sx={{flexShrink:0}} onClick={()=>mutate()} disabled={isLoading}>Refresh</Button>}</Stack>
 {isLoading && <LinearProgress/>}{error && <Alert severity="error">{error.message}</Alert>}{!chat && data && !ready && !error && <Alert severity="info">{data.message}</Alert>}{ready && !data.complete && <Alert severity="warning">Limited records; aggregate metrics may be unavailable.</Alert>}
 {overview && <><Grid container spacing={3}>{metrics.map(([label,key])=><Grid key={key} size={{xs:12,sm:6,lg:4}}><Card><CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h3" sx={{mt:1}}>{metricValue(key,ready&&data.complete?data.metrics?.[key]:null)}</Typography></CardContent></Card></Grid>)}</Grid><GrowthCharts scope={section}/>{!passenger && <Card><CardContent><Typography variant="h6">Most requested services · last 30 days</Typography><Stack spacing={2} sx={{mt:2}}>{ready && data.popular?.map(({name,count})=><Box key={name}><Stack direction="row" justifyContent="space-between"><Typography variant="body2">{name}</Typography><Typography variant="subtitle2">{count}</Typography></Stack><LinearProgress variant="determinate" value={100*count/data.popular[0].count} sx={{height:8,borderRadius:2,mt:0.5}}/></Box>)}{(!ready || !data.popular?.length)&&<Typography color="text.secondary">{ready?'No requests in this period.':'Service popularity unavailable.'}</Typography>}</Stack></CardContent></Card>}</>}
 {!overview && !chat && <Card><CardContent><Stack spacing={2}><Stack direction={{xs:'column',md:'row'}} spacing={2}><TextField fullWidth label={catalog?'Search services':passenger?'Search passengers':'Search requests'} value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/>{!passenger&&filter('Status','status',status,setStatus)}{canFinance&&!passenger&&!catalog&&filter('Payment','paymentStatus',payment,setPayment)}{canFinance&&!passenger&&!catalog&&filter('Refund','refundStatus',refund,setRefund)}</Stack>{catalog&&<Stack direction="row" spacing={1}><Button variant="contained" disabled>Add service</Button><Button variant="outlined" disabled>Archive service</Button><Typography variant="caption" sx={{alignSelf:'center'}}>{canManage?'Catalog editing is not enabled yet.':'Your role is read-only.'}</Typography></Stack>}</Stack></CardContent><TableContainer><Table sx={{minWidth:catalog?650:passenger?750:1100}}><TableHead><TableRow>{columns.map(([label,key])=><TableCell key={key}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{filtered.slice(safePage*size,(safePage+1)*size).map(r=><TableRow key={r.id} hover>{columns.map(([,key])=><TableCell key={key}>{((key==='name'&&passenger)||key==='passenger'||key==='mechanic')?<Stack direction="row" alignItems="center" spacing={1} sx={{minWidth:130}}>{!['—','Unassigned'].includes(r[key])&&<Avatar src={key==='name'?r.avatar:r[key+'Avatar']} alt={r[key]}>{r[key]?.[0]}</Avatar>}<Typography variant="subtitle2">{display(r[key])}</Typography></Stack>:key.endsWith('At')?date(r[key]):key==='amount'?money(r[key],r.currency):key.toLowerCase().endsWith('status')?<StatusChip field={key} value={r[key]}/>:display(r[key])}</TableCell>)}</TableRow>)}{!filtered.length&&<TableRow><TableCell colSpan={columns.length} align="center">{isLoading?'Loading…':ready?'No matching records':'Records unavailable'}</TableCell></TableRow>}</TableBody></Table></TableContainer><TablePagination component="div" count={filtered.length} page={safePage} rowsPerPage={size} rowsPerPageOptions={[10,25,50]} onPageChange={(_,v)=>setPage(v)} onRowsPerPageChange={e=>{setSize(Number(e.target.value));setPage(0);}}/></Card>}
 {chat&&<><Alert severity="info">Customer-facing sender: FitaFaal Support. Messaging remains disabled until conversation membership and mobile sender rendering are verified.</Alert><Grid container spacing={3}><Grid size={{xs:12,md:4}}><Card sx={{minHeight:440}}><CardContent><Typography variant="h6">Conversations</Typography><Typography color="text.secondary" sx={{mt:2}}>No connected conversations.</Typography></CardContent></Card></Grid><Grid size={{xs:12,md:8}}><Card><CardContent><Stack spacing={2}><Typography variant="h6">Passenger support chat</Typography><Box sx={{minHeight:300,display:'grid',placeItems:'center'}}><Typography color="text.secondary">Select a conversation once messaging is connected.</Typography></Box><TextField multiline minRows={2} label="Message draft (local only)" value={draft} onChange={e=>setDraft(e.target.value)} disabled={!canSend}/><Button variant="contained" disabled>Send message</Button>{!canSend&&<Typography variant="caption">Your role does not permit sending messages.</Typography>}</Stack></CardContent></Card></Grid></Grid></>}
 </Stack></DashboardContent>;
}
