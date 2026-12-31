'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { EstadoErro } from '@/components/estado-erro';
import {
  type Specialty,
  useCreateSpecialtyMutation,
  useDeleteSpecialtyMutation,
  useSpecialtiesQuery,
  useSpecialtySuggestionsQuery,
  useUpdateSpecialtyMutation,
} from '@/hooks/apiHooks/useSpecialties';

export default function SpecialtiesPage() {
  const { t } = useTranslation();
  const { data: list = [], isLoading, isError, error, refetch } = useSpecialtiesQuery();
  const { data: suggestions = [] } = useSpecialtySuggestionsQuery();
  const createMutation = useCreateSpecialtyMutation();
  const updateMutation = useUpdateSpecialtyMutation();
  const deleteMutation = useDeleteSpecialtyMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Specialty | null>(null);
  const [name, setName] = useState('');

  const jaCadastradas = new Set(list.map((s) => s.name.toLowerCase()));
  const sugestoesLivres = suggestions.filter((s) => !jaCadastradas.has(s.toLowerCase()));

  const openNew = () => {
    setEditing(null);
    setName('');
    setModalOpen(true);
  };

  const openEdit = (row: Specialty) => {
    setEditing(row);
    setName(row.name);
    setModalOpen(true);
  };

  const salvar = async (nome: string, id?: string) => {
    const limpo = nome.trim();
    if (!limpo) return;
    try {
      if (id) await updateMutation.mutateAsync({ id, name: limpo });
      else await createMutation.mutateAsync(limpo);
      setModalOpen(false);
      setEditing(null);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('specialties.saveError')));
    }
  };

  const remover = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('specialties.removeError')));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-heading font-bold text-primary mb-6">{t('specialties.title')}</h1>
      <Card>
        <CardContent className="pt-6 space-y-4">
          <p className="text-muted-foreground">{t('specialties.description')}</p>
          <Button onClick={openNew} className="w-full bg-primary sm:w-auto">
            <Plus className="w-4 h-4 mr-2" /> {t('specialties.new')}
          </Button>

          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : isError ? (
            <EstadoErro error={error} onRetry={() => refetch()} />
          ) : list.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">{t('specialties.empty')}</p>
          ) : (
            <ul className="divide-y divide-border-strong rounded-lg border border-border-strong">
              {list.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 p-3">
                  <span className="min-w-0 truncate font-medium">{s.name}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" aria-label={t('specialties.edit')} onClick={() => openEdit(s)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={t('specialties.remove')}
                          className="text-red-600 dark:text-state-danger-fg hover:text-red-700 dark:hover:text-state-danger-fg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('specialties.deleteTitle')}</AlertDialogTitle>
                          <AlertDialogDescription>{t('specialties.deleteDescription')}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('specialties.cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remover(s.id)}>{t('specialties.remove')}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {sugestoesLivres.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{t('specialties.suggestions')}</p>
              <div className="flex flex-wrap gap-2">
                {sugestoesLivres.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={createMutation.isPending}
                    onClick={() => salvar(s)}
                  >
                    <Plus className="w-3 h-3 mr-1" /> {s}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t('specialties.editTitle') : t('specialties.newTitle')}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void salvar(name, editing?.id);
            }}
            className="space-y-4"
          >
            <div className="space-y-1">
              <Label htmlFor="specialty-name">{t('specialties.nameLabel')}</Label>
              <Input
                id="specialty-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('specialties.namePlaceholder')}
              />
            </div>
            <DialogFooter>
              <Button type="submit" className="bg-primary" disabled={!name.trim()}>
                {editing ? t('specialties.save') : t('specialties.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
