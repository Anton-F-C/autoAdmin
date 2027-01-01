'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { Alert, Avatar, Badge, Box, Button, CircularProgress, Drawer, IconButton, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useAuthContext } from 'src/auth/hooks';
import { RouterLink } from 'src/routes/components';
import { Iconify } from 'src/components/iconify';
import { staffFetcher } from 'src/sections/analytics/staff-fetch';
import { supabase } from 'src/lib/supabase';

export function NotificationsDrawer({ sx, ...other }) {
  const {user} = useAuthContext();
  const [open,setOpen] = useState(false);
  const [tab,setTab] = useState('all');
  const [busy,setBusy] = useState(false);
  const [actionError,setActionError] = useState('');
  const {data,error,isLoading,mutate} = useSWR(user?.id?['/api/admin/notifications',user.id,user.role]:null,staffFetcher,{refreshInterval:open?60_000:180_000,revalidateOnFocus:false,shouldRetryOnError:false,dedupingInterval:15_000});
  const items = error ? [] : data?.items ?? [];
  const active = items.filter(i=>!i.archived);
  const unread = active.filter(i=>!i.read);
  const archived = items.filter(i=>i.archived);
  const visible = tab==='unread'?unread:tab==='archived'?archived:active;
  async function change(action,ids) {
    if (!ids.length || busy) return;
    setBusy(true);setActionError('');
    try {
      const {data:{session}} = await supabase.auth.getSession();
      if (!session||session.user.id!==user?.id) throw new Error('Sign in again.');
      const res = await fetch('/api/admin/notifications',{method:'PATCH',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,ids})});
      const body = await res.json();
      if (!res.ok) throw new Error(body.error||'Unable to update notifications.');
      await mutate();
    } catch(e) {setActionError(e.message);}
    finally {setBusy(false);}
  }
  return <>
    <IconButton aria-label="Notifications" onClick={()=>{setOpen(true);mutate();}} sx={sx} {...other}>
      <Badge badgeContent={unread.length} color="error"><Iconify width={24} icon="solar:bell-bing-bold-duotone"/></Badge>
    </IconButton>
    <Drawer anchor="right" open={open} onClose={()=>setOpen(false)} slotProps={{backdrop:{invisible:true},paper:{sx:{width:1,maxWidth:440}}}}>
      <Stack direction="row" spacing={1} sx={{alignItems:"center",p:2.5}}>
        <Typography variant="h6" sx={{flex:1}}>Notifications</Typography>
        <Button size="small" disabled={busy||!unread.length} onClick={()=>change('read',unread.map(i=>i.id))}>Mark all read</Button>
        <IconButton aria-label="Close notifications" onClick={()=>setOpen(false)}><Iconify icon="mingcute:close-line"/></IconButton>
      </Stack>
      <Tabs variant="fullWidth" value={tab} onChange={(_,v)=>setTab(v)}>
        <Tab value="all" label={'All '+active.length}/><Tab value="unread" label={'Unread '+unread.length}/><Tab value="archived" label={'Archived '+archived.length}/>
      </Tabs>
      <Box sx={{px:2.5,pt:1.5}}><Typography variant="caption" color="text.secondary">Latest 100 events · last 30 days</Typography></Box>
      {error&&<Alert severity="error" sx={{m:2}}>{error.message}</Alert>}
      {!!data?.warnings?.length&&<Alert severity="warning" sx={{m:2}}>Partial feed: {data.warnings.join(', ')} unavailable.</Alert>}
      {actionError&&<Alert severity="error" sx={{m:2}}>{actionError}</Alert>}
      {isLoading&&<Box sx={{p:4,textAlign:'center'}}><CircularProgress size={28}/></Box>}
      {!isLoading&&!error&&!visible.length&&!data?.warnings?.length&&<Box sx={{p:4,textAlign:'center'}}><Typography color="text.secondary">{tab==='archived'?'No archived notifications.':tab==='unread'?'You’re all caught up.':'No recent notifications.'}</Typography></Box>}
      <Box sx={{overflowY:'auto',flex:1}}>
        {visible.map(i=><Stack key={i.id} direction="row" spacing={1.5} sx={{p:2.5,borderBottom:'1px dashed',borderColor:'divider',bgcolor:i.read?'transparent':'action.hover'}}>
          <Avatar src={i.avatar||undefined} alt="" sx={{width:38,height:38}}>{i.category==='Messages'?'M':i.category==='Refunds'?'R':i.category==='App downloads'?'D':'S'}</Avatar>
          <Box sx={{flex:1,minWidth:0}}>
            <Typography variant="subtitle2">{i.title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{overflowWrap:'anywhere'}}>{i.detail}</Typography>
            <Typography variant="caption" color="text.secondary">{new Date(i.at).toLocaleString()} · {i.category}</Typography>
            <Stack direction="row" sx={{gap:0.5,flexWrap:"wrap",mt:1}}>
              {i.href&&<Button size="small" component={RouterLink} href={i.href} onClick={()=>{if(!i.read)change('read',[i.id]);setOpen(false);}}>View</Button>}
              {!i.read&&<Button size="small" disabled={busy} onClick={()=>change('read',[i.id])}>Mark read</Button>}
              <Button size="small" color="inherit" disabled={busy} onClick={()=>change(i.archived?'restore':'archive',[i.id])}>{i.archived?'Restore':'Archive'}</Button>
            </Stack>
          </Box>
          {!i.read&&!i.archived&&<Box sx={{width:8,height:8,borderRadius:'50%',bgcolor:'info.main',mt:1,flexShrink:0}}/>}
        </Stack>)}
      </Box>
      <Box sx={{p:2,borderTop:'1px solid',borderColor:'divider'}}><Button fullWidth disabled={isLoading} onClick={()=>mutate()}>Refresh</Button></Box>
    </Drawer>
  </>;
}
