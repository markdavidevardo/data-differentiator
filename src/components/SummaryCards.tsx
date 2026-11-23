import { ArrowRightLeft, CheckCircle2, TrendingDown, TrendingUp, UserMinus, UserPlus } from 'lucide-react';
import { Button } from './ui/Button';
import type { ReconciliationSummary } from '../utils/matcher';
import { useNumberFormat } from '../utils/useSettings';

interface SummaryCardsProps {
  summary: ReconciliationSummary;
  activeFilter: string;
  onFilterChange: (filter: string) => void;
}

export function SummaryCards({ summary, activeFilter, onFilterChange }: SummaryCardsProps) {
  const { value } = useNumberFormat();
  const net = summary.netAmountDifference;
  const categories = [
    { key: 'IDENTICAL', label: 'Identical', hint: 'Same name and value', count: summary.identicalCount, Icon: CheckCircle2 },
    { key: 'VALUES_CHANGED', label: 'Values changed', hint: 'Same name, new value', count: summary.changedContributionCount, Icon: ArrowRightLeft },
    { key: 'DATASET_A_ONLY', label: 'Dataset A only', hint: 'Missing in Dataset B', count: summary.row1OnlyCount, Icon: UserMinus },
    { key: 'DATASET_B_ONLY', label: 'Dataset B only', hint: 'Missing in Dataset A', count: summary.row2OnlyCount, Icon: UserPlus },
  ];

  return (
    <section className="summary-section">
      <div className="totals-grid">
        <div className="total-item">
          <p><span className="dataset-dot" aria-hidden="true" />Dataset A total</p>
          <div><strong>{value(summary.row1TotalAmount)}</strong><span>{summary.row1TotalCount} entries</span></div>
        </div>
        <div className="total-item">
          <p><span className="dataset-dot" aria-hidden="true" />Dataset B total</p>
          <div><strong>{value(summary.row2TotalAmount)}</strong><span>{summary.row2TotalCount} entries</span></div>
        </div>
        <div className="total-item net-total">
          <p>{net > 0 ? <TrendingUp size={17} /> : <TrendingDown size={17} />}Net difference (B − A)</p>
          <div>
            <strong>{net > 0 ? '+' : ''}{value(net)}</strong>
            <span>{net === 0 ? 'No net change' : net > 0 ? 'Net increase' : 'Net decrease'}</span>
          </div>
        </div>
      </div>
      <div className="category-grid">
        {categories.map(({ key, label, hint, count, Icon }) => (
          <Button
            key={key}
            data-status={key}
            className={`category-item ${activeFilter === key ? 'selected' : ''}`}
            aria-pressed={activeFilter === key}
            onClick={() => onFilterChange(activeFilter === key ? 'ALL' : key)}
          >
            <span className="category-icon"><Icon size={21} /></span>
            <span><strong>{count}</strong><span className="category-label">{label}</span><small>{hint}</small></span>
          </Button>
        ))}
      </div>
    </section>
  );
}
