'use client';

import useSWR from 'swr';
import { Alert, Card, CardContent, CardHeader, Chip, Grid, Stack, Typography } from '@mui/material';
import { useAuthContext } from 'src/auth/hooks';
import { AppCurrentDownload } from 'src/sections/overview/app/app-current-download';
import { staffFetcher } from './staff-fetch';

const titles = [['Active users','activeUsers'],['Installed audience','installed'],['Total downloads','downloads']];
function formatted(value) { return typeof value==='number' && Number.isFinite(value) ? value.toLocaleString() : '—'; }

export function StoreMetrics({details=false}) {
  const { user } = useAuthContext();
  const {data,error,isLoading} = useSWR(user?.id?['/api/analytics/app-overview',user.id,user.role]:null,staffFetcher,{refreshInterval:15*60*1000,revalidateOnFocus:false});
  const metrics = !error ? data?.appMetrics : null;
  const installed = metrics?.installed;
  const available = installed?.available && [installed.apple,installed.google].every(v=>typeof v==='number'&&Number.isFinite(v));
  const integrations = !error ? data?.integrations : null;
  return <Stack spacing={3}>
    {error && <Alert severity="warning">Store reporting status is unavailable. Supabase metrics are independent.</Alert>}
    <Grid container spacing={3}>{titles.map(([title,key])=>{
      const value = metrics?.[key];
      return <Grid key={key} size={{xs:12,md:4}}><Card sx={{height:'100%'}}><CardContent>
        <Typography variant="subtitle2">{title}</Typography>
        <Typography variant="h3" sx={{my:1}}>{value?.available?formatted(value.total):'—'}</Typography>
        <Typography color="text.secondary" variant="caption">{isLoading?'Checking sources…':value?.available?'Reported by stores':'Store metric unavailable'}</Typography>
        {details && <Stack direction="row" sx={{justifyContent:"space-between",mt:2}}><Typography variant="body2">iOS: {value?.available?formatted(value.apple):'—'}</Typography><Typography variant="body2">Android: {value?.available?formatted(value.google):'—'}</Typography></Stack>}
      </CardContent></Card></Grid>;
    })}</Grid>
    <Grid container spacing={3}>
      <Grid size={{xs:12,md:6}}>
        {available && installed.apple+installed.google>0 ? <AppCurrentDownload title="Installed audience" subheader="iOS vs Android" chart={{series:[{label:'iOS',value:installed.apple},{label:'Android',value:installed.google}]}}/> :
          <Card sx={{height:'100%'}}><CardHeader title="Installed audience" subheader="iOS vs Android"/><CardContent><Typography color="text.secondary">{available?'No installs reported.':'The platform distribution will appear once comparable store reports are retrieved.'}</Typography></CardContent></Card>}
      </Grid>
      <Grid size={{xs:12,md:6}}><Card sx={{height:'100%'}}><CardHeader title="Store report sources"/><CardContent><Stack spacing={2}>
        <Stack direction="row" sx={{justifyContent:"space-between",alignItems:"center",gap:1}}><Typography>Apple App Store</Typography><Chip size="small" label={isLoading?'Checking…':integrations?.apple?.status==='api-verified'?'API verified':'Unavailable'} color={integrations?.apple?.status==='api-verified'?'success':'default'}/></Stack>
        <Stack direction="row" sx={{justifyContent:"space-between",alignItems:"center",gap:1}}><Typography>Google Play</Typography><Chip size="small" label={isLoading?'Checking…':integrations?.google?.status==='report-access-verified'?'Report access verified':integrations?.google?.status==='configured-report-access-unverified'?'Configured; access unverified':'Unavailable'} color={integrations?.google?.status==='report-access-verified'?'success':'default'}/></Stack>
        <Typography variant="caption" color="text.secondary">A verified connection does not mean analytics reports have been imported.</Typography>
      </Stack></CardContent></Card></Grid>
    </Grid>
  </Stack>;
}
