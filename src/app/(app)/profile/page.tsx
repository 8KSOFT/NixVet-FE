'use client';

import React, { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { SpecialtyField } from '@/components/shared/specialty-field';
import { Loader2, User } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { useProfileQuery, useUpdateProfileMutation, userKeys } from '@/hooks/apiHooks/useUsers';
import { ProfilePhotoUploader } from '@/components/shared/profile-photo';
import { AcessoDaConta } from '@/components/perfil/acesso-da-conta';

interface ProfileFormValues {
  name: string;
  crmv: string;
  specialty: string;
  sipeagro_number: string;
}

export default function ProfilePage() {
  const { t } = useTranslation('common');
  const {
    register,
    control,
    handleSubmit,
    reset,
  } = useForm<ProfileFormValues>();

  const { data: profile, isLoading: loading, isError } = useProfileQuery();
  const updateMutation = useUpdateProfileMutation();
  const saving = updateMutation.isPending;

  useEffect(() => {
    if (isError) {
      toast.error(t('profile.loadError'));
      return;
    }
    if (!profile) return;
    // keepDirtyValues: trocar o e-mail atualiza o perfil sem apagar o que está digitado aqui.
    reset(
      {
        name: profile.name,
        crmv: profile.crmv ?? '',
        specialty: profile.specialty ?? '',
        sipeagro_number: profile.sipeagro_number ?? '',
      },
      { keepDirtyValues: true },
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, isError]);

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      const updated = await updateMutation.mutateAsync(values);
      const raw = localStorage.getItem('user');
      const prev = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        'user',
        JSON.stringify({
          ...prev,
          name: updated.name,
        }),
      );
      toast.success(t('profile.saved'));
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('profile.saveError')));
    }
  };

  return (
    <div>
      <h2 className="text-2xl font-semibold text-foreground mb-6 flex items-center gap-2">
        <User className="w-6 h-6" /> {t('profile.title')}
      </h2>
      <Card className="max-w-xl rounded-xl shadow-sm border border-border/80">
        <CardContent className="pt-6">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {/* `/users/me` resolve o id pelo token — a tela não precisa carregá-lo. */}
              <ProfilePhotoUploader
                target="/users/me"
                invalidate={[userKeys.all]}
                label={t('photo.labels.you')}
                url={profile?.photo_url}
                name={profile?.name}
              />
              <div>
                <Label>{t('profile.name')}</Label>
                <Input {...register('name', { required: true })} />
              </div>
              <div>
                <Label>{t('profile.crmv')}</Label>
                <Input {...register('crmv')} />
              </div>
              <div>
                <Label>{t('profile.sipeagro')}</Label>
                <Input maxLength={20} {...register('sipeagro_number')} />
                <p className="text-xs text-muted-foreground mt-1">{t('profile.sipeagroHint')}</p>
              </div>
              <div>
                <Label>{t('profile.specialty')}</Label>
                <Controller
                  name="specialty"
                  control={control}
                  render={({ field }) => <SpecialtyField value={field.value} onChange={field.onChange} />}
                />
              </div>
              <Button type="submit" disabled={saving} className="bg-primary">
                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {t('profile.save')}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
      {!loading && profile && (
        <div className="mt-4">
          <AcessoDaConta email={profile.email} />
        </div>
      )}
    </div>
  );
}
