import Chip from '@mui/material/Chip';
import { statusLabel, statusTone } from './status-colors';

const tones = {
  green: ['#dcfce7', '#166534', '#14532d', '#bbf7d0'],
  red: ['#fee2e2', '#991b1b', '#7f1d1d', '#fecaca'],
  yellow: ['#fef3c7', '#854d0e', '#713f12', '#fde68a'],
  orange: ['#ffedd5', '#9a3412', '#7c2d12', '#fed7aa'],
};

export function StatusChip({ field, value }) {
  const tone = tones[statusTone(field, value)];
  return <Chip size="small" label={statusLabel(value)} sx={tone ? theme => ({
    bgcolor: tone[0], color: tone[1], fontWeight: 600,
    ...theme.applyStyles('dark', { bgcolor: tone[2], color: tone[3] }),
  }) : undefined} />;
}
