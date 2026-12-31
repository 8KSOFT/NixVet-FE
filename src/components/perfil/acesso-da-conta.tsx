'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from '@/hooks/useTranslation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUpdateProfileMutation } from '@/hooks/apiHooks/useUsers';
import { getApiErrorMessage } from '@/app/utils/api-error-message';

type Aberto = 'email' | 'senha' | null;

/**
 * E-mail e senha ficam fora do formulário do perfil: aqui só se vê o e-mail
 * atual, e cada troca abre a própria janela, que sempre pede a senha atual.
 * Fica fora do `<form>` do perfil de propósito: o submit de uma janela (portal)
 * borbulha pela árvore do React e salvaria o formulário de fora junto.
 */
export function AcessoDaConta({ email }: { email: string }) {
  const { t } = useTranslation('common');
  const [aberto, setAberto] = useState<Aberto>(null);
  const fechar = () => setAberto(null);

  return (
    <Card className="max-w-xl rounded-xl shadow-sm border border-border/80">
      <CardContent className="space-y-4 pt-6">
        <h3 className="text-base font-semibold text-foreground">{t('profile.access')}</h3>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{t('profile.email')}</p>
            <p className="truncate text-sm font-medium">{email}</p>
          </div>
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setAberto('email')}>
            {t('profile.changeEmail')}
          </Button>
        </div>
        <div className="flex flex-col gap-2 border-t border-border/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs text-muted-foreground">{t('profile.password')}</p>
            <p className="text-sm font-medium" aria-hidden>
              ••••••••
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setAberto('senha')}>
            {t('profile.changePassword')}
          </Button>
        </div>
      </CardContent>

      {/* Montadas só quando abertas: fechar descarta o que foi digitado, senha inclusive. */}
      <Dialog open={aberto === 'email'} onOpenChange={(v) => !v && fechar()}>
        {aberto === 'email' && (
          <DialogContent>
            <FormularioDeEmail emailAtual={email} aoFechar={fechar} />
          </DialogContent>
        )}
      </Dialog>
      <Dialog open={aberto === 'senha'} onOpenChange={(v) => !v && fechar()}>
        {aberto === 'senha' && (
          <DialogContent>
            <FormularioDeSenha aoFechar={fechar} />
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}

/** Depois de trocar o e-mail, o novo endereço ainda não foi confirmado. */
function marcarEmailPorConfirmar() {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return;
    localStorage.setItem('user', JSON.stringify({ ...JSON.parse(raw), email_confirmed_at: null }));
  } catch {
    // Sessão local ilegível: o perfil vindo do servidor continua valendo.
  }
}

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return (
    <p role="alert" className="mt-1 text-xs text-destructive">
      {mensagem}
    </p>
  );
}

function Rodape({ salvando, aoFechar }: { salvando: boolean; aoFechar: () => void }) {
  const { t } = useTranslation('common');
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={aoFechar}>
        {t('profile.cancel')}
      </Button>
      <Button type="submit" disabled={salvando} className="bg-primary">
        {salvando && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />}
        {t('profile.confirm')}
      </Button>
    </DialogFooter>
  );
}

function FormularioDeEmail({ emailAtual, aoFechar }: { emailAtual: string; aoFechar: () => void }) {
  const { t } = useTranslation('common');
  const mutacao = useUpdateProfileMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ email: string; senhaAtual: string }>({ defaultValues: { email: '', senhaAtual: '' } });

  const enviar = handleSubmit(async ({ email, senhaAtual }) => {
    try {
      await mutacao.mutateAsync({ email: email.trim(), current_password: senhaAtual });
      marcarEmailPorConfirmar();
      toast.success(t('profile.emailChanged'));
      aoFechar();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('profile.saveError')));
    }
  });

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('profile.changeEmail')}</DialogTitle>
        <DialogDescription>{t('profile.emailHint')}</DialogDescription>
      </DialogHeader>
      <div>
        <Label htmlFor="novo-email">{t('profile.newEmail')}</Label>
        <Input
          id="novo-email"
          type="email"
          autoComplete="email"
          {...register('email', {
            validate: (v) => {
              const novo = v.trim().toLowerCase();
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novo)) return t('profile.emailInvalid');
              return novo !== emailAtual.trim().toLowerCase() || t('profile.sameEmail');
            },
          })}
        />
        <Erro mensagem={errors.email?.message} />
      </div>
      <div>
        <Label htmlFor="senha-para-email">{t('profile.currentPassword')}</Label>
        <Input
          id="senha-para-email"
          type="password"
          autoComplete="current-password"
          {...register('senhaAtual', { validate: (v) => !!v.trim() || t('profile.currentPasswordRequired') })}
        />
        <Erro mensagem={errors.senhaAtual?.message} />
      </div>
      <Rodape salvando={mutacao.isPending} aoFechar={aoFechar} />
    </form>
  );
}

function FormularioDeSenha({ aoFechar }: { aoFechar: () => void }) {
  const { t } = useTranslation('common');
  const mutacao = useUpdateProfileMutation();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<{ senhaAtual: string; nova: string; confirmacao: string }>({
    defaultValues: { senhaAtual: '', nova: '', confirmacao: '' },
  });

  const enviar = handleSubmit(async ({ senhaAtual, nova }) => {
    try {
      await mutacao.mutateAsync({ password: nova, current_password: senhaAtual });
      toast.success(t('profile.passwordChanged'));
      aoFechar();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('profile.saveError')));
    }
  });

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('profile.changePassword')}</DialogTitle>
        <DialogDescription>{t('profile.passwordHint')}</DialogDescription>
      </DialogHeader>
      <div>
        <Label htmlFor="senha-atual">{t('profile.currentPassword')}</Label>
        <Input
          id="senha-atual"
          type="password"
          autoComplete="current-password"
          {...register('senhaAtual', { validate: (v) => !!v.trim() || t('profile.currentPasswordRequired') })}
        />
        <Erro mensagem={errors.senhaAtual?.message} />
      </div>
      <div>
        <Label htmlFor="senha-nova">{t('profile.newPassword')}</Label>
        <Input
          id="senha-nova"
          type="password"
          autoComplete="new-password"
          {...register('nova', { validate: (v) => v.trim().length >= 8 || t('profile.passwordMin') })}
        />
        <Erro mensagem={errors.nova?.message} />
      </div>
      <div>
        <Label htmlFor="senha-confirmacao">{t('profile.confirmPassword')}</Label>
        <Input
          id="senha-confirmacao"
          type="password"
          autoComplete="new-password"
          {...register('confirmacao', { validate: (v) => v === getValues('nova') || t('profile.passwordMismatch') })}
        />
        <Erro mensagem={errors.confirmacao?.message} />
      </div>
      <Rodape salvando={mutacao.isPending} aoFechar={aoFechar} />
    </form>
  );
}
