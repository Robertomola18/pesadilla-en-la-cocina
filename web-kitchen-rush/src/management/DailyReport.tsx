import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, ReceiptText, ShoppingBag } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { money } from './format';
import { DailyChallenges } from './DailyChallenges';
import { challengeBonus } from './daily-challenges';
import { summarizeReport } from './report';
import type { Report } from './types';

type DailyReportProps = {
  report: Report;
  previous?: Report;
  restaurantName: string;
  closing: boolean;
  onContinue: () => void;
  onClose: () => void;
  onInteriors?: () => void;
};

/** The same immutable daily receipt is shown at closing and when reopened from the ledger. */
export function DailyReport({ report, previous, restaurantName, closing, onContinue, onClose, onInteriors }: DailyReportProps) {
  const summary = summarizeReport(report, previous);
  const change = summary.profitChange;
  const ChangeIcon = change === null || change === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  const rows = [
    { label: 'Ventas de comida', value: report.revenue },
    { label: 'Propinas', value: report.tips },
    { label: 'Ingresos totales', value: summary.totalRevenue, total: true },
    { label: 'Ingredientes', value: -report.ingredients },
    { label: 'Costes de personal', value: -report.wages },
    { label: 'Alquiler', value: -report.rent },
    ...(report.debtPayment > 0 ? [{ label: 'Devolución del préstamo', value: -report.debtPayment }] : []),
    { label: 'Costes totales', value: -summary.totalCosts, total: true },
  ];
  return <Dialog open onOpenChange={open => { if (!open && !closing) onClose(); }}>
    <DialogContent
      onEscapeKeyDown={event => { if (closing) event.preventDefault(); }}
      onPointerDownOutside={event => { if (closing) event.preventDefault(); }}
      className="flex max-h-[90svh] w-[calc(100%-24px)] max-w-[580px] flex-col gap-0 overflow-hidden rounded-3xl border-paper bg-paper p-0 text-ink shadow-[0_6px_0_#73513d55,0_24px_60px_#1b252355] sm:rounded-3xl [&>button:last-child]:hidden"
    >
      <div className="shrink-0 border-b border-dashed border-ink/20 px-5 py-4 sm:px-7">
        <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.18em] text-teal"><ReceiptText size={16} aria-hidden="true" />Resumen diario del negocio <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-gold/25 px-2 py-1 tracking-normal">Jornada {report.day}</span></div>
        <DialogTitle className="font-display text-3xl">{closing ? 'Eso es todo.' : `Resumen de la jornada ${report.day}`}</DialogTitle>
        <DialogDescription className="mt-1 break-words text-xs text-ink/65">{restaurantName} · Recibo de cierre de la jornada {report.day}</DialogDescription>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold sm:px-7" role="region" aria-label="Detalles del informe diario" tabIndex={0} data-testid="report-scroll">
        <dl className="grid grid-cols-2 gap-3">
          <div className="min-w-0 rounded-2xl bg-white/50 p-3"><dt className="text-xs font-bold text-ink/65">Ingresos totales</dt><dd data-testid="report-revenue" className="mt-1 break-words font-display text-2xl tabular-nums sm:text-3xl">{money(summary.totalRevenue)}</dd><p className="mt-1 text-[10px] text-ink/60">Ventas de comida + propinas</p></div>
          <div className="min-w-0 rounded-2xl bg-white/50 p-3"><dt className="text-xs font-bold text-ink/65">Costes de personal</dt><dd data-testid="report-labor" className="mt-1 break-words font-display text-2xl tabular-nums sm:text-3xl">{money(report.wages)}</dd><p className="mt-1 text-[10px] text-ink/60">Todas las nóminas</p></div>
          <div className={cn('col-span-2 rounded-2xl p-4', report.profit < 0 ? 'bg-tomato/10' : 'bg-teal text-paper')}>
            <div className="flex flex-wrap items-center justify-between gap-2"><dt className="font-bold">Beneficio neto</dt><span className={cn('rounded-full px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide', report.profit < 0 ? 'bg-tomato/15 text-tomato' : 'bg-paper/15')}>{report.profit < 0 ? 'Pérdida' : report.profit > 0 ? 'Jornada rentable' : 'Empate'}</span></div>
            <dd data-testid="report-profit" className={cn('mt-1 break-words font-display text-4xl tabular-nums', report.profit < 0 && 'text-tomato')}>{report.profit > 0 ? '+' : ''}{money(report.profit)}</dd>
            <p className="mt-2 text-xs opacity-80">{summary.margin === null ? 'Sin ventas hoy · margen no disponible' : `${summary.margin.toFixed(1)} % de margen neto`}{report.debtPayment > 0 ? ' · tras devolver el préstamo' : ''}</p>
          </div>
        </dl>
        <div className={cn('my-3 flex items-start gap-2 rounded-xl p-3 text-xs', change === null || change === 0 ? 'bg-ink/5 text-ink/65' : change > 0 ? 'bg-teal/10 text-teal' : 'bg-tomato/10 text-tomato')} data-testid="report-comparison">
          <ChangeIcon size={18} className="shrink-0" aria-hidden="true" />
          <p>{change === null ? report.day === 1 ? 'Tu primera jornada. Mañana se comparará con hoy.' : 'No hay resúmenes anteriores para comparar.' : change === 0 ? `Beneficio neto sin cambios respecto a la jornada ${previous!.day}.` : `Beneficio neto ${money(Math.abs(change))} ${change > 0 ? 'más alto' : 'más bajo'} que en la jornada ${previous!.day}.`}</p>
        </div>
        <table className="w-full text-sm" aria-label={`Ingresos y gastos de la jornada ${report.day}`}>
          <caption className="pb-2 text-left font-display text-lg">Cada euro, contabilizado</caption>
          <thead><tr className="text-[10px] uppercase tracking-wider text-ink/60"><th scope="col" className="pb-2 text-left font-extrabold">Ingresos y gastos</th><th scope="col" className="pb-2 text-right font-extrabold">Importe</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.label} className={cn('border-t border-ink/10', row.total && 'bg-teal/5')}><th scope="row" className={cn('py-2 pl-2 text-left font-semibold', row.total && 'font-extrabold')}>{row.label}</th><td className="py-2 pr-2 text-right font-extrabold tabular-nums">{money(row.value)}</td></tr>)}</tbody>
          <tfoot><tr className="border-t-2 border-dashed border-ink/25"><th scope="row" className="py-3 pl-2 text-left font-display text-lg">Beneficio neto</th><td className={cn('py-3 pr-2 text-right font-display text-xl tabular-nums', report.profit < 0 ? 'text-tomato' : 'text-teal')}>{money(report.profit)}</td></tr></tfoot>
        </table>
        <p className="text-[11px] leading-relaxed text-ink/60">El resultado diario = ventas de comida + propinas − ingredientes − nóminas − alquiler{report.debtPayment > 0 ? ' − devolución del préstamo' : ''}. Construir, contratar, formar y todas las recompensas de desafíos e hitos se contabilizan aparte del resultado de la jornada.</p>
        {report.challenges.length > 0 && <div className="mt-4"><div data-testid="report-challenge-bonus" className="mb-3 rounded-xl bg-gold/20 p-3 text-xs"><p className="flex justify-between gap-2 font-extrabold"><span>Bonificación del desafío · pagada aparte</span><span className="text-teal">+{money(challengeBonus(report.challenges))}</span></p><p className="mt-1 text-ink/65">Se añade a tu efectivo al conseguirla. No se incluye en los ingresos ni en el beneficio neto anteriores.</p></div><DailyChallenges challenges={report.challenges} day={report.day} archived /></div>}
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-dashed border-ink/20 pt-4 text-center">{[['Clientes servidos', report.served], ['Clientes perdidos', report.missed], ['Valoración del día', `${report.rating.toFixed(1)}/5`]].map(([label, value]) => <div key={label}><dt className="text-[10px] text-ink/65">{label}</dt><dd className="mt-1 font-display text-xl tabular-nums">{value}</dd></div>)}</dl>
      </div>
      <div className="shrink-0 border-t border-ink/10 px-5 pb-5 pt-3 sm:px-7">
        <p className="mb-3 text-center text-[11px] text-ink/60">Guardado en el Libro mayor · tu equipo sigue trabajando</p>
        {onInteriors && <button type="button" onClick={onInteriors} className="mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal/20 bg-teal/5 px-3 text-sm font-extrabold text-teal hover:bg-teal/10"><ShoppingBag size={17} aria-hidden="true" />Comprar interiores</button>}
        <button className="game-button game-button-primary min-h-12 w-full text-lg" onClick={closing ? onContinue : onClose}>{closing ? `Planificar jornada ${report.day + 1}` : 'Volver al Libro mayor'}<ArrowRight size={18} aria-hidden="true" /></button>
      </div>
    </DialogContent>
  </Dialog>;
}
