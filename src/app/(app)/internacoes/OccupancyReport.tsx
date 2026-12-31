'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EstadoErro } from '@/components/estado-erro';
import { useOccupancyReportQuery } from '@/hooks/apiHooks/useHospitalizations';

const iso = (d: Date) => d.toLocaleDateString('en-CA');

function defaultFrom() {
  const d = new Date();
  d.setDate(d.getDate() - 29);
  return iso(d);
}

/**
 * Ocupação das internações: quantos pacientes estavam internados a cada dia,
 * pico, média e permanência média. Não há taxa em %: a clínica não cadastra
 * capacidade de leitos, então os números são absolutos.
 */
export function OccupancyReport() {
  const { t, i18n } = useTranslation('common');
  const [from, setFrom] = useState(defaultFrom());
  const [to, setTo] = useState(iso(new Date()));
  const { data, isLoading, isError, error, refetch } = useOccupancyReportQuery(from, to);

  const dia = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(i18n.language);
  const maximo = Math.max(1, ...(data?.daily.map((x) => x.hospitalized) ?? [1]));
  const periodoInvalido = from > to;

  const desfechos: Array<[string, string]> = [
    ['discharged', t('internacoes.occupancy.outcome.discharged')],
    ['transferred', t('internacoes.occupancy.outcome.transferred')],
    ['deceased', t('internacoes.occupancy.outcome.deceased')],
  ];
  const gravidades: Array<['stable' | 'attention' | 'critical', string]> = [
    ['stable', t('internacoes.occupancy.severity.stable')],
    ['attention', t('internacoes.occupancy.severity.attention')],
    ['critical', t('internacoes.occupancy.severity.critical')],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="w-full sm:w-auto">
          <label htmlFor="occ-from" className="mb-1 block text-xs text-muted-foreground">
            {t('internacoes.occupancy.from')}
          </label>
          <Input id="occ-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-full sm:w-40" />
        </div>
        <div className="w-full sm:w-auto">
          <label htmlFor="occ-to" className="mb-1 block text-xs text-muted-foreground">
            {t('internacoes.occupancy.to')}
          </label>
          <Input id="occ-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="w-full sm:w-40" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t('internacoes.occupancy.hint')}</p>

      {periodoInvalido ? (
        <p className="text-sm text-destructive">{t('internacoes.occupancy.invalidPeriod')}</p>
      ) : isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : isError || !data ? (
        <EstadoErro error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              [t('internacoes.occupancy.kpi.admissions'), String(data.admissions)],
              [t('internacoes.occupancy.kpi.discharges'), String(data.discharges)],
              [t('internacoes.occupancy.kpi.averageStay'), t('internacoes.occupancy.days', { value: data.average_stay_days })],
              [t('internacoes.occupancy.kpi.averageHospitalized'), String(data.average_hospitalized)],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardContent className="pt-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('internacoes.occupancy.chartTitle')}</CardTitle>
              <p className="text-xs text-muted-foreground">
                {t('internacoes.occupancy.peak', { count: data.peak.hospitalized, date: dia(data.peak.date) })}
              </p>
            </CardHeader>
            <CardContent>
              <div
                role="img"
                aria-label={t('internacoes.occupancy.chartAria', { days: data.period.days })}
                className="flex h-40 items-end gap-px"
              >
                {data.daily.map((d) => (
                  <div
                    key={d.date}
                    title={`${dia(d.date)}: ${d.hospitalized}`}
                    className="min-w-px flex-1 rounded-t-sm bg-primary/70"
                    style={{ height: `${Math.max(2, (d.hospitalized / maximo) * 100)}%` }}
                  />
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                <span>{dia(data.period.from)}</span>
                <span>{dia(data.period.to)}</span>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('internacoes.occupancy.outcomesTitle')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {desfechos.map(([key, label]) => (
                    <li key={key} className="flex justify-between">
                      <span>{label}</span>
                      <span className="font-semibold">{data.outcomes[key] ?? 0}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('internacoes.occupancy.nowTitle')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {gravidades.map(([key, label]) => (
                    <li key={key} className="flex justify-between">
                      <span>{label}</span>
                      <span className="font-semibold">{data.currently_active_by_severity[key] ?? 0}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
