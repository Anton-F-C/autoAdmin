'use client';
import {useState} from 'react';
import {Alert,Button,Card,CardContent,MenuItem,Stack,TextField,Typography} from '@mui/material';
import {gmd} from './finance-revenue-chart';
export function FinanceActionDraft({section,records=[],balance}){
 const [selected,setSelected]=useState(''),[amount,setAmount]=useState(''),[name,setName]=useState(''),[note,setNote]=useState(''),[network,setNetwork]=useState('wave'),[email,setEmail]=useState(''),[date,setDate]=useState('');
 const row=records.find(r=>r.id===selected);
 if(!['payouts','refunds','invoices','earnings'].includes(section))return null;
 const invoice=section==='invoices',refund=section==='refunds',earnings=section==='earnings';
 const title=invoice?'Prepare invoice':refund?'Prepare refund review':'Prepare mechanic payout';
 return <Card><CardContent><Stack spacing={2}><Typography variant="h6">{title}</Typography><Alert severity="warning">Local preview only. No funds will move, no provider invoice will be created, and this form does not persist or approve a financial decision.</Alert>
 {(refund||earnings)&&<TextField select label={refund?'Verified refund case':'Completed request'} value={selected} onChange={e=>{setSelected(e.target.value);setAmount('');}}>
 <MenuItem value="">Select a record</MenuItem>{records.filter(r=>r.id).map(r=><MenuItem key={r.id} value={r.id}>{r.customer??r.mechanic??'Request'} · {String(r.id).slice(0,8)}</MenuItem>)}</TextField>}
 {refund&&row&&<Alert severity="info">Review ceiling: {gmd(row.full)} · If retaining the fee: {gmd(row.lessFee)}. {row.proposal??''} Prior refunds and actual provider records must be reconciled.</Alert>}
 {earnings&&row&&<Alert severity="info">Indicative mechanic share: {gmd(row.mechanicShare)}. Verify all deductions, disputes and prior payouts.</Alert>}
 {(!refund&&!earnings)&&<TextField label={invoice?'Customer name':'Mechanic name or ID'} value={name} onChange={e=>setName(e.target.value)}/>}
 {!invoice&&!refund&&!earnings&&<><TextField select label="Network" value={network} onChange={e=>setNetwork(e.target.value)}>{['wave','afrimoney','bank'].map(n=><MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField><Typography color="text.secondary">Settled payout wallet: {balance?gmd(balance.payout):'Unavailable'}. Recipient verification and fee quote are pending; do not enter bank details here.</Typography></>}
 {invoice&&<><TextField label="Customer email" type="email" value={email} onChange={e=>setEmail(e.target.value)}/><TextField label="Due date" type="date" slotProps={{inputLabel:{shrink:true}}} value={date} onChange={e=>setDate(e.target.value)}/></>}
 <TextField label="Proposed amount (GMD)" value={amount} onChange={e=>setAmount(e.target.value)} slotProps={{htmlInput:{inputMode:'decimal'}}}/>
 <TextField multiline minRows={3} label={invoice?'Invoice line item / notes':refund?'Eligibility evidence and reason':'Reconciliation notes'} value={note} onChange={e=>setNote(e.target.value)}/>
 <Stack direction="row" spacing={1}><Button variant="contained" disabled>{invoice?'Issue invoice':refund?'Approve and issue refund':'Confirm payout'}</Button><Button onClick={()=>{setSelected('');setAmount('');setName('');setEmail('');setDate('');setNote('');setNetwork('wave');}}>Clear preview</Button></Stack></Stack></CardContent></Card>;
}
