'use client';
import {useState} from 'react';
import {Alert,Box,Button,Card,CardContent,Chip,Grid,MenuItem,Stack,Table,TableBody,TableCell,TableContainer,TableHead,TableRow,TextField,Typography} from '@mui/material';
import {DashboardContent} from 'src/layouts/dashboard';
import {FinanceRevenueChart,gmd,useFinance} from './finance-revenue-chart';
import {FinanceActionDraft} from './finance-action-draft';

const config={
 overview:['Finance overview','Verified collections and ModemPay balances.'],
 transactions:['Transactions','Payments and refunds reported by ModemPay.'],
 earnings:['Mechanic earnings','Indicative contractual shares for completed, verified requests.'],
 payouts:['Payouts','Provider transfer history and wallet balance.'],
 refunds:['Refunds','Review refund eligibility and recorded refund cases.'],
 invoices:['Invoices','Internal service charge records; official invoice issuance is not connected.'],
};
const cols={
 transactions:[['reference','Reference'],['customer','Customer'],['method','Method'],['status','Status'],['amount','Amount'],['refunded','Refunded'],['currency','Currency'],['date','Date']],
 earnings:[['mechanic','Mechanic'],['id','Service request'],['gross','Gross collected'],['mechanicShare','Mechanic share'],['platformShare','FitaFaal share'],['status','Review state'],['date','Completed']],
 payouts:[['reference','Reference'],['recipient','Recipient'],['network','Network'],['amount','Amount'],['fee','Fee'],['currency','Currency'],['status','Status'],['date','Date']],
 refunds:[['request','Service request'],['customer','Passenger'],['status','Status'],['reason','Reason'],['requested','Requested (DB)'],['full','Full refund ceiling'],['lessFee','If fee retained'],['recordedRefund','Recorded refund'],['proposal','Evidence review'],['date','Created']],
 invoices:[['id','Service request'],['customer','Passenger'],['amount','Quoted charge'],['verifiedPaid','Verified paid'],['status','Checkout state'],['date','Date']],
};
const moneyKeys=new Set(['amount','refunded','gross','mechanicShare','platformShare','fee','requested','full','lessFee','recordedRefund','verifiedPaid']);
const statusColor=x=>['completed','paid','successful'].includes(x)?'success':['failed','cancelled','reversed','rejected'].includes(x)?'error':['pending','processing','review_needed','queued','pending_review','created','reserved','approved'].includes(x)?'warning':'default';
const dateText=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Banjul',dateStyle:'medium',timeStyle:'short',hourCycle:'h23'}).format(new Date(v)):'—';
function Cell({value,field,row}) {
 if(field==='status')return <Chip size="small" color={statusColor(value)} label={value??'Unknown'}/>;
 if(field==='date')return dateText(value);
 if(moneyKeys.has(field))return row.currency&&row.currency!=='GMD'?(value==null?'—':row.currency+' '+value):gmd(value);
 return value??'—';
}
function Metric({label,value,note}){return <Grid size={{xs:12,sm:6,md:3}}><Card sx={{height:'100%'}}><CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h4" sx={{my:1}}>{value}</Typography><Typography variant="caption" color="text.secondary">{note}</Typography></CardContent></Card></Grid>;}
export function FinanceView({section='overview'}){
 const {data,error,isLoading,mutate}=useFinance(section);
 const [search,setSearch]=useState(''),[status,setStatus]=useState('all');
 const source=data?.source, records=source?.available?source.records??[]:[];
 const statuses=[...new Set(records.map(r=>r.status).filter(Boolean))];
 const filtered=records.filter(r=>(status==='all'||r.status===status)&&Object.values(r).some(v=>String(v??'').toLowerCase().includes(search.toLowerCase())));
 const balance=data?.balance?.available?data.balance:null;
 return <DashboardContent maxWidth="xl"><Stack spacing={3}>
 <Stack direction={{xs:'column',sm:'row'}} sx={{justifyContent:"space-between",alignItems:{sm:"center"}}} spacing={1}>
 <Box><Typography variant="h4">{config[section][0]}</Typography><Typography color="text.secondary">{config[section][1]}</Typography></Box>
 <Stack direction="row" spacing={1}>{data?.mode&&<Chip label={data.mode==='test'?'TEST DATA':'LIVE DATA'} color={data.mode==='test'?'warning':'success'}/>}<Button variant="outlined" disabled={isLoading} onClick={()=>mutate()}>Refresh</Button></Stack></Stack>
 {error&&<Alert severity="error">{error.message}</Alert>}
 {data?.message&&<Alert severity="warning">{data.message}</Alert>}
 {source?.coverage&&<Alert severity="info">{source.coverage}</Alert>}
 {source?.unclassified>0&&<Alert severity="warning">{source.unclassified} legacy records lack a verified mode-specific receipt. They are excluded from these financial totals until reconciled.</Alert>}
 <FinanceActionDraft section={section} records={records} balance={balance}/>
 {section==='overview'?<><Grid container spacing={2}>
 <Metric label="Verified gross collections" value={gmd(data?.gross)} note="New verified receipt ledger"/>
 <Metric label="Verified payments" value={data?.verifiedCount??'—'} note="Count, not profit"/>
 <Metric label="Awaiting settlement" value={gmd(balance?.available)} note="ModemPay available balance"/>
 <Metric label="Payout wallet" value={gmd(balance?.payout)} note="ModemPay settled balance"/>
 </Grid><FinanceRevenueChart/><Alert severity="info">Net revenue, processing fees and completed refund totals require reconciliation. No estimates are substituted.</Alert></>:<>
 {section==='payouts'&&<Grid container spacing={2}><Metric label="Payout wallet" value={gmd(balance?.payout)} note="Settled balance"/><Metric label="Awaiting settlement" value={gmd(balance?.available)} note="Unsettled balance"/></Grid>}
 {section==='refunds'&&<Alert severity="warning">Amounts are review ceilings, not approvals. Check the original verified transaction, prior refunds, departure, work and travel evidence before authorizing any refund. Distance is not measured by the current app.</Alert>}
 {section==='earnings'&&<Alert severity="info">Before processor fees, adjustments and any disbursements. Completion and payment alone do not establish that a payout is due.</Alert>}
 {section==='invoices'&&<Alert severity="info">These are service charge references, not issued invoices.</Alert>}
 <Card><CardContent><Stack spacing={2}><Stack direction={{xs:'column',sm:'row'}} spacing={2}><TextField fullWidth label="Search records" value={search} onChange={e=>setSearch(e.target.value)}/><TextField select label="Status" value={status} onChange={e=>setStatus(e.target.value)} sx={{minWidth:180}}><MenuItem value="all">All statuses</MenuItem>{statuses.map(s=><MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField></Stack>
 <TableContainer><Table sx={{minWidth:850}}><TableHead><TableRow>{cols[section].map(([k,label])=><TableCell key={k}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{filtered.map((r,i)=><TableRow key={r.id??i}>{cols[section].map(([k])=><TableCell key={k} sx={{maxWidth:240,overflowWrap:'anywhere'}}><Cell field={k} value={r[k]} row={r}/></TableCell>)}</TableRow>)}{!filtered.length&&<TableRow><TableCell colSpan={cols[section].length} align="center">{isLoading?'Loading…':!source?.available?'Source unavailable or not configured.':records.length?'No matching records.':'No records returned.'}</TableCell></TableRow>}</TableBody></Table></TableContainer>
 </Stack></CardContent></Card></>}
 {section==='refunds'&&source?.available&&source.unclassifiedRecords?.length>0&&<Card><CardContent><Stack spacing={2}><Typography variant="h6">Legacy refund cases · mode unknown</Typography><Alert severity="warning">Not included in test or live balances. Reconcile with the original provider transaction before relying on the recorded status.</Alert><TableContainer><Table><TableHead><TableRow>{['Request','Status','Reason','Created'].map(c=><TableCell key={c}>{c}</TableCell>)}</TableRow></TableHead><TableBody>{source.unclassifiedRecords.map(r=><TableRow key={r.id}><TableCell>{r.request}</TableCell><TableCell><Cell field="status" value={r.status} row={r}/></TableCell><TableCell>{r.reason}</TableCell><TableCell>{dateText(r.date)}</TableCell></TableRow>)}</TableBody></Table></TableContainer></Stack></CardContent></Card>}
 <Typography variant="caption" color="text.secondary">Read-only finance access. Refund execution and transfers remain disabled pending controlled end-to-end reconciliation.</Typography>
 </Stack></DashboardContent>;
}
