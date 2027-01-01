'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Alert, Box, Card, CardContent, CardHeader, Chip, Grid, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { Chart, useChart } from 'src/components/chart';
import { useAuthContext } from 'src/auth/hooks';
import { countAxis, GRANULARITIES, localDay } from 'src/utils/analytics/growth';
import { staffFetcher } from './staff-fetch';

const ranges = {
  hour:'Selected day · 24-hour clock',
  day:'Last 30 days ending on selected date',
  week:'Last 12 Monday–Sunday weeks',
  month:'Last 12 calendar months',
  quarter:'Quarters of selected year',
  year:'Years since 2026',
};
const descriptions = {
  registrations:['Registered users and mechanics','Existing passenger and mechanic profiles, grouped by creation date. Deleted profiles and historical role changes are not reconstructed.'],
  requests:['Service request activity','Created by request date; completed and cancelled by their recorded outcome timestamps.'],
  mechanicActivity:['Mechanic activity','Acceptance, rejection and timeout events; completed service requests. Events may recur for the same request.'],
  notifications:['Push notification history','Notifications grouped by creation time and current delivery status. These are not webhook events.'],
  passengerActivity:['Passenger service activity','Unique requesting passengers and total requests created in each interval. Not app sessions.'],
};
const groupsByScope = {
  home:['registrations','requests'], mechanics:['registrations','mechanicActivity'],
  passengers:['registrations','passengerActivity'], 'service-requests':['requests'],
  metrics:['notifications'],
};

function TrendCard({group, result, granularity, scope, loading, error}) {
  const theme = useTheme();
  const [mode,setMode] = useState(group === 'registrations' ? 'cumulative' : 'interval');
  const [hidden,setHidden] = useState([]);
  const data = result?.groups?.[group]?.[mode] || [];
  const buckets = result?.buckets || [];
  const colors = [theme.palette.primary.main,theme.palette.info.main,theme.palette.warning.main,theme.palette.success.main];
  const series = data.filter(s=>!hidden.includes(s.name));
  const options = useChart({
    chart:{animations:{enabled:false},toolbar:{show:false}},
    colors:data.flatMap((s,i)=>hidden.includes(s.name)?[]:[colors[i % colors.length]]),
    stroke:{curve:'straight',width:2.5}, markers:{size:3},
    xaxis:{categories:buckets.map((b,i)=>String(i)),tickAmount:Math.min(8,Math.max(1,buckets.length-1)),labels:{
      rotate:-35, hideOverlappingLabels:true, formatter:value=>buckets[Number(value)]?.label ?? '',
    }},
    yaxis:countAxis(series.flatMap(s=>s.data)),
    tooltip:{shared:true,intersect:false,x:{formatter:(value, opts)=> {
      const index = opts?.dataPointIndex ?? Number(value);
      const b = buckets[index];
      return b ? b.title + (b.partial?' · partial interval':'') : '';
    }},y:{formatter:value=>Number.isFinite(value)?value.toLocaleString():'—'}},
    legend:{show:false},
  });
  const [baseTitle,description] = descriptions[group];
  const title = group === 'registrations' && scope === 'mechanics' ? 'Mechanic growth' : group === 'registrations' && scope === 'passengers' ? 'Passenger growth' : baseTitle;
  return <Card>
    <CardHeader title={title} subheader={description} />
    <CardContent>
      {group==='registrations' && <TextField select size="small" label="Count" value={mode} onChange={e=>setMode(e.target.value)} sx={{minWidth:190,mb:2}}>
        <MenuItem value="cumulative">Cumulative registrations</MenuItem><MenuItem value="interval">New registrations</MenuItem>
      </TextField>}
      {loading && <LinearProgress/>}
      {error && <Alert severity="error">{error.message}</Alert>}
      {!loading && !error && result && <>
        <Stack direction="row" sx={{flexWrap:"wrap",gap:1,mb:1}}>
          {data.map((s,i)=><Chip key={s.name} label={s.name} variant={hidden.includes(s.name)?'outlined':'filled'} onClick={()=>setHidden(h=>h.includes(s.name)?h.filter(n=>n!==s.name):[...h,s.name])}
            aria-pressed={!hidden.includes(s.name)} icon={<Box component="span" sx={{width:10,height:10,borderRadius:'50%',bgcolor:colors[i%colors.length],ml:1}}/>}/>)}
        </Stack>
        {series.length > 0 && buckets.length > 0 ? <Chart key={`${granularity}-${result.date}-${result.zone}-${mode}`} type="line" series={series} options={options} sx={{height:350}}/> : <Typography color="text.secondary" sx={{py:6,textAlign:'center'}}>Select a series to display.</Typography>}
        {buckets.some(b=>b.partial) && <Typography variant="caption" color="text.secondary">The final interval is partial. Counts are current through the selected date.</Typography>}
      </>}
    </CardContent>
  </Card>;
}

export function GrowthCharts({scope='home'}) {
  const {user} = useAuthContext();
  const [granularity,setGranularity] = useState('month');
  const [zone,setZone] = useState('Africa/Banjul');
  const [localZone,setLocalZone] = useState('Africa/Banjul');
  const [date,setDate] = useState('');
  useEffect(()=>{setLocalZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Banjul');},[]);
  const max = localDay(Date.now(),zone);
  const params = new URLSearchParams({scope,granularity,zone,...(date?{date}:{})});
  const {data,error,isLoading} = useSWR(user?.id?[`/api/analytics/growth?${params}`,user.id,user.role]:null,staffFetcher,{refreshInterval:60000,revalidateOnFocus:true});
  return <Stack spacing={2}>
    <Card><CardContent><Stack direction={{xs:'column',sm:'row'}} sx={{alignItems:{xs:"stretch",sm:"center"},flexWrap:"wrap",gap:2}}>
      <Box sx={{flexGrow:1}}><Typography variant="h6">Historical trends</Typography><Typography variant="caption" color="text.secondary">{ranges[granularity]}</Typography></Box>
      <TextField select label="Interval" size="small" value={granularity} onChange={e=>setGranularity(e.target.value)} sx={{minWidth:120}}>
        {GRANULARITIES.map(v=><MenuItem key={v} value={v}>{v[0].toUpperCase()+v.slice(1)}</MenuItem>)}
      </TextField>
      <TextField type="date" label="As of date" size="small" value={date || max} onChange={e=>setDate(e.target.value)} slotProps={{inputLabel:{shrink:true},htmlInput:{min:'2026-01-01',max}}}/>
      <TextField select label="Time zone" size="small" value={zone} onChange={e=>{setZone(e.target.value);setDate('');}} sx={{minWidth:155}}>
        <MenuItem value="Africa/Banjul">Gambia (GMT)</MenuItem>
        {localZone!=='Africa/Banjul' && <MenuItem value={localZone}>Local ({localZone})</MenuItem>}
      </TextField>
    </Stack></CardContent></Card>
    <Grid container spacing={3}>
      {groupsByScope[scope].map(group=><Grid key={group} size={12}><TrendCard group={group} result={data} scope={scope} granularity={granularity} loading={isLoading || !user} error={error}/></Grid>)}
    </Grid>
  </Stack>;
}
