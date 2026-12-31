'use client';

import { logarErroDeApi } from '@/lib/problem';
import React from 'react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { useTranslation } from '@/hooks/useTranslation';
import { getApiMessage } from '@/app/types/api-response';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { Controller, useForm } from 'react-hook-form';
import { TelefoneInput } from '@/components/telefone-input';
import { exibirTelefone, somenteDigitos, telefoneValido } from '@/lib/telefone';
import { Settings, Save, Search, Plus, Loader2, Bell } from 'lucide-react';
import axios from 'axios';
import { formatCepMask } from '@/lib/format-cep';
import Link from 'next/link';
import {
  useTenantMeQuery,
  useUpdateTenantMeMutation,
  useCreateTenantMutation,
} from '@/hooks/apiHooks/useTenantSettings';
import {
  useGoogleStatusQuery,
  useGoogleCalendarsQuery,
  useGoogleConnectMutation,
  useGoogleDisconnectMutation,
  useSaveGoogleCalendarSettingsMutation,
  useGoogleForceSyncMutation,
} from '@/hooks/apiHooks/useGoogleIntegration';

function getCurrentUserRole(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('user');
    const user = raw ? JSON.parse(raw) : null;
    return user?.role ?? null;
  } catch {
    return null;
  }
}

interface ClinicFormValues {
  clinicName: string;
  email: string;
  phone: string;
  brandName: string;
  logoUrl: string;
  primaryColor: string;
  subdomain: string;
  // `customDomain` não entra no formulário: o campo é somente-leitura na tela
  // (configurado pelo suporte, porque depende de DNS e certificado). Deixá-lo
  // aqui criaria campo órfão — registrado, enviado e ignorado pela API.
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

interface TenantFormValues {
  name: string;
  code: string;
  initialUserName?: string;
  initialUserEmail?: string;
  initialUserPassword?: string;
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const { register, control, setValue, getValues, handleSubmit } = useForm<ClinicFormValues>();
  const {
    register: registerTenant,
    handleSubmit: handleSubmitTenant,
    reset: resetTenant,
  } = useForm<TenantFormValues>();

  const [loadingCep, setLoadingCep] = React.useState(false);
  const currentRole = getCurrentUserRole();
  const isSuperAdmin = currentRole === 'superadmin';
  const canManageChatbot = currentRole === 'admin' || currentRole === 'manager' || isSuperAdmin;

  const { data: tenantMe, isLoading: loading } = useTenantMeQuery();
  const updateTenantMutation = useUpdateTenantMeMutation();
  const createTenantMutation = useCreateTenantMutation();
  const creatingTenant = createTenantMutation.isPending;
  const chatbotEnabled = Boolean(tenantMe?.whatsapp_ai_chatbot_enabled);
  const chatbotSaving = updateTenantMutation.isPending;

  const { data: googleStatus = { connected: false }, refetch: refetchGoogleStatus } = useGoogleStatusQuery();
  const { data: googleCalendars = [], refetch: refetchGoogleCalendars } = useGoogleCalendarsQuery(googleStatus.connected);
  const googleConnectMutation = useGoogleConnectMutation();
  const googleDisconnectMutation = useGoogleDisconnectMutation();
  const saveGoogleCalendarMutation = useSaveGoogleCalendarSettingsMutation();
  const googleForceSyncMutation = useGoogleForceSyncMutation();
  const googleLoading =
    googleConnectMutation.isPending || googleDisconnectMutation.isPending || saveGoogleCalendarMutation.isPending;
  const forceSyncing = googleForceSyncMutation.isPending;

  const [selectedCalendarId, setSelectedCalendarId] = React.useState<string>('primary');
  const [syncDirection, setSyncDirection] = React.useState('both');

  React.useEffect(() => {
    if (!googleStatus.connected) return;
    const savedId = googleStatus.calendarId || 'primary';
    const validIds = googleCalendars.map((c) => c.id);
    const resolvedId = validIds.includes(savedId) ? savedId : (googleCalendars.find((c) => c.primary)?.id || 'primary');
    setSelectedCalendarId(resolvedId);
    setSyncDirection(googleStatus.syncDirection || 'both');
  }, [googleStatus, googleCalendars]);

  const handleGoogleConnect = async () => {
    try {
      const url = await googleConnectMutation.mutateAsync();
      if (!url) {
        toast.error(t('settingsHub.google.connectFailedToast'));
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
      toast.info(t('settingsHub.google.connectInfoToast'));
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsHub.google.connectErrorToast')));
    }
  };

  const handleGoogleDisconnect = async () => {
    try {
      await googleDisconnectMutation.mutateAsync();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsHub.google.disconnectErrorToast')));
    }
  };

  const handleGoogleSaveCalendar = async () => {
    try {
      await saveGoogleCalendarMutation.mutateAsync({ calendarId: selectedCalendarId, syncDirection });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsHub.google.saveErrorToast')));
    }
  };

  const handleForceSync = async () => {
    try {
      await googleForceSyncMutation.mutateAsync();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsHub.google.syncErrorToast')));
    }
  };

  React.useEffect(() => {
    if (!tenantMe) return;
    const data = tenantMe;

    let street = '';
    let number = '';
    let complement = '';
    let neighborhood = '';
    let city = '';
    let state = '';

    if (data.address) {
      const parts = data.address.split(' - ');
      if (parts.length >= 3) {
        const firstPart = parts[0].split(',');
        street = firstPart[0];
        number = firstPart[1] ? firstPart[1].trim() : '';
        if (parts.length >= 4) {
          complement = parts[1];
          neighborhood = parts[2];
          const cityState = parts[3].split('/');
          city = cityState[0];
          state = cityState[1] || '';
        } else {
          neighborhood = parts[1];
          const cityState = parts[2].split('/');
          city = cityState[0];
          state = cityState[1] || '';
        }
      }
    }

    setValue('clinicName', data.name ?? '');
    setValue('email', data.email ?? '');
    setValue('phone', exibirTelefone(data.phone));
    setValue('brandName', data.brand_name ?? '');
    setValue('logoUrl', data.logo_url ?? '');
    setValue('primaryColor', data.primary_color ?? '');
    setValue('subdomain', data.subdomain ?? '');
    setValue('cep', formatCepMask(data.cep) ?? '');
    setValue('street', street);
    setValue('number', number);
    setValue('complement', complement);
    setValue('neighborhood', neighborhood);
    setValue('city', city);
    setValue('state', state);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantMe]);

  const handleCepSearch = async () => {
    const cepValue = getValues('cep');
    if (!cepValue) return;

    const cep = cepValue.replace(/\D/g, '');
    if (cep.length !== 8) {
      toast.warning(t('settingsHub.clinic.cepInvalidToast'));
      return;
    }

    setValue('street', '');
    setValue('neighborhood', '');
    setValue('city', '');
    setValue('state', '');

    setLoadingCep(true);
    try {
      const response = await axios.get(`https://viacep.com.br/ws/${cep}/json/`);
      if (response.data.erro) {
        toast.error(t('settingsHub.clinic.cepNotFoundToast'));
        return;
      }
      const { logradouro, bairro, localidade, uf } = response.data;
      setValue('street', logradouro);
      setValue('neighborhood', bairro);
      setValue('city', localidade);
      setValue('state', uf);
    } catch (error) {
      logarErroDeApi('Error fetching CEP:', error);
      toast.error(t('settingsHub.clinic.cepFetchErrorToast'));
    } finally {
      setLoadingCep(false);
    }
  };

  const onFinish = async (values: ClinicFormValues) => {
    if (values.phone && !telefoneValido(values.phone)) {
      toast.error(t('telefone.invalido'));
      return;
    }
    try {
      toast.loading(t('settingsHub.clinic.savingToast'), { id: 'saving' });
      const fullAddress = values.street
        ? `${values.street}, ${values.number}${values.complement ? ` - ${values.complement}` : ''} - ${values.neighborhood} - ${values.city}/${values.state}`
        : '';
      const result = await updateTenantMutation.mutateAsync({
        name: values.clinicName,
        email: values.email,
        phone: values.phone ? somenteDigitos(values.phone) : '',
        brand_name: values.brandName,
        logo_url: values.logoUrl,
        primary_color: values.primaryColor,
        subdomain: values.subdomain,
        address: fullAddress,
        cep: values.cep,
      });
      toast.success(getApiMessage(result) ?? t('settingsHub.clinic.saveSuccessToast'), { id: 'saving' });
    } catch (error) {
      logarErroDeApi('Error saving settings:', error);
      toast.error(t('settingsHub.clinic.saveErrorToast'), { id: 'saving' });
    }
  };

  const onCreateTenant = async (values: TenantFormValues) => {
    if (!values.name?.trim() || !values.code?.trim()) {
      toast.warning(t('settingsHub.newClinic.fillRequiredToast'));
      return;
    }
    try {
      const payload: { name: string; code: string; initialUser?: { name: string; email: string; password: string } } = {
        name: values.name.trim(),
        code: values.code.trim().toUpperCase(),
      };
      if (values.initialUserEmail?.trim() && values.initialUserPassword && values.initialUserName?.trim()) {
        payload.initialUser = {
          name: values.initialUserName.trim(),
          email: values.initialUserEmail.trim(),
          password: values.initialUserPassword,
        };
      }
      await createTenantMutation.mutateAsync(payload);
      resetTenant();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsHub.newClinic.createErrorToast')));
    }
  };

  const saveChatbotToggle = async (enabled: boolean) => {
    try {
      const result = await updateTenantMutation.mutateAsync({ whatsapp_ai_chatbot_enabled: enabled });
      toast.success(
        getApiMessage(result) ??
          (enabled ? t('settingsHub.chatbot.enabledToast') : t('settingsHub.chatbot.disabledToast')),
      );
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsHub.chatbot.saveErrorToast')));
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-heading font-semibold text-foreground flex items-center gap-2 mb-6">
        <Settings className="w-6 h-6 text-primary" /> {t('settingsHub.title')}
      </h1>

      {canManageChatbot && (
        <Card className="mb-6 shadow-sm border-primary/20 bg-gradient-to-br from-primary/5 to-background">
          <CardHeader>
            <CardTitle className="text-foreground font-semibold text-base">
              {t('settingsHub.chatbot.title')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Switch
                  checked={chatbotEnabled}
                  disabled={chatbotSaving}
                  onCheckedChange={(v) => void saveChatbotToggle(v)}
                />
                {chatbotSaving && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                <span className="font-semibold">
                  {chatbotEnabled ? t('settingsHub.chatbot.active') : t('settingsHub.chatbot.inactive')}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mb-0">
                {t('settingsHub.chatbot.descriptionPart1')} <strong>{t('settingsHub.chatbot.descriptionActive')}</strong>{' '}
                {t('settingsHub.chatbot.descriptionPart2')} <code className="text-xs">OPENAI_API_KEY</code>{' '}
                {t('settingsHub.chatbot.descriptionPart3')}
              </p>
              <Link
                href="/chatbot-workflows"
                className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 mt-2"
              >
                {t('settingsHub.chatbot.workflowLink')} →
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="mb-6 shadow-sm border-blue-100 dark:border-state-info-fg/30 bg-blue-50/60 dark:bg-state-info-bg/50">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-foreground font-semibold">
            <Bell className="size-4 text-blue-600 dark:text-state-info-fg" />
            {t('settingsHub.reminders.title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">
            {t('settingsHub.reminders.description')}
          </p>
          <Link href="/settings/reminders">
            <Button variant="outline" size="sm">
              {t('settingsHub.reminders.configureButton')} →
            </Button>
          </Link>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>{t('settingsHub.clinic.title')}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onFinish)} className="flex flex-col gap-4 md:gap-6">
              <div className="flex flex-col gap-2">
                <Label>{t('settingsHub.clinic.clinicName')}</Label>
                <Input {...register('clinicName')} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>{t('settingsHub.clinic.email')}</Label>
                <Input {...register('email')} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>{t('settingsHub.clinic.phone')}</Label>
                <Controller
                  name="phone"
                  control={control}
                  render={({ field }) => (
                    <TelefoneInput
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value}
                      onValueChange={field.onChange}
                    />
                  )}
                />
              </div>
              <div id="identidade-visual" className="flex flex-col gap-4 scroll-mt-24">
                <Separator />
                <div>
                  <h3 className="text-sm font-bold text-foreground">{t('settingsHub.clinic.visualIdentityTitle')}</h3>
                  <p className="text-xs text-muted-foreground">{t('settingsHub.clinic.visualIdentityDescription')}</p>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.brandName')}</Label>
                  <Input {...register('brandName')} placeholder={t('settingsHub.clinic.brandNamePlaceholder')} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.logoUrl')}</Label>
                  <Input {...register('logoUrl')} placeholder="https://cdn.empresa.com/logo.png" />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label>{t('settingsHub.clinic.primaryColor')}</Label>
                    <Input {...register('primaryColor')} placeholder="#2563eb" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label>{t('settingsHub.clinic.subdomain')}</Label>
                    <Input {...register('subdomain')} placeholder="vixen" />
                  </div>
                </div>
                {/*
                  Somente-leitura de propósito. O domínio próprio depende de
                  apontamento de DNS e emissão de certificado, então quem
                  configura é o suporte — e um campo editável aqui salvava,
                  dizia "sucesso" e voltava ao valor antigo no recarregamento.
                */}
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.customDomain')}</Label>
                  <Input
                    value={tenantMe?.custom_domain ?? ''}
                    placeholder={t('settingsHub.clinic.customDomainEmpty')}
                    readOnly
                    disabled
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('settingsHub.clinic.customDomainHelp')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-1 flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.cep')}</Label>
                  <div className="flex gap-2">
                    <Input {...register('cep')} disabled={loadingCep} placeholder="00000-000" className="flex-1" />
                    <Button
                      type="button"
                      size="icon" aria-label={t('a11y.search')}
                      onClick={handleCepSearch}
                      disabled={loadingCep}
                      className="bg-primary"
                    >
                      {loadingCep ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-2 flex flex-col gap-2">
                      <Label>{t('settingsHub.clinic.street')}</Label>
                      <Input {...register('street')} placeholder={t('settingsHub.clinic.streetPlaceholder')} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label>{t('settingsHub.clinic.number')}</Label>
                      <Input {...register('number')} placeholder="123" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.complement')}</Label>
                  <Input {...register('complement')} placeholder={t('settingsHub.clinic.complementPlaceholder')} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.neighborhood')}</Label>
                  <Input {...register('neighborhood')} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.city')}</Label>
                  <Input {...register('city')} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="flex flex-col gap-2">
                  <Label>{t('settingsHub.clinic.state')}</Label>
                  <Input {...register('state')} maxLength={2} />
                </div>
              </div>

              <div>
                <Button type="submit" className="bg-primary">
                  <Save className="w-4 h-4 mr-2" />
                  {t('settingsHub.clinic.saveButton')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card id="google-agenda" className="shadow-sm scroll-mt-24">
          <CardHeader>
            <CardTitle>{t('settingsHub.google.title')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3">
              <div>
                <h4 className="font-bold text-foreground">{t('settingsHub.google.status')}</h4>
                <p className="text-muted-foreground">
                  {googleStatus.connected
                    ? `${t('settingsHub.google.connectedLabel')}${googleStatus.accountEmail ? ` (${googleStatus.accountEmail})` : ''}`
                    : t('settingsHub.google.disconnectedLabel')}
                </p>
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button onClick={handleGoogleConnect} disabled={googleLoading} className="bg-primary">
                  {googleLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {t('settingsHub.google.connectButton')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => { void refetchGoogleStatus(); void refetchGoogleCalendars(); }}
                  disabled={googleLoading}
                >
                  {googleLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {t('settingsHub.google.refreshButton')}
                </Button>
                {googleStatus.connected && (
                  <Button variant="destructive" onClick={handleGoogleDisconnect} disabled={googleLoading}>
                    {t('settingsHub.google.disconnectButton')}
                  </Button>
                )}
              </div>
              {googleStatus.connected && (
                <>
                  <Separator />
                  <div className="flex flex-col gap-3">
                    <div>
                      <Label className="text-sm font-semibold">{t('settingsHub.google.calendarLabel')}</Label>
                      {googleCalendars.length > 0 ? (
                        <select
                          className="w-full border rounded px-3 py-2 text-sm mt-1 dark:border-input"
                          value={selectedCalendarId}
                          onChange={(e) => setSelectedCalendarId(e.target.value)}
                        >
                          {googleCalendars.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.summary}{c.primary ? ` ${t('settingsHub.google.primaryCalendarSuffix')}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          value={selectedCalendarId}
                          onChange={(e) => setSelectedCalendarId(e.target.value)}
                          placeholder={t('settingsHub.google.calendarIdPlaceholder')}
                        />
                      )}
                    </div>
                    <div>
                      <Label className="text-sm font-semibold">{t('settingsHub.google.syncDirectionLabel')}</Label>
                      <select
                        className="w-full border rounded px-3 py-2 text-sm mt-1 dark:border-input"
                        value={syncDirection}
                        onChange={(e) => setSyncDirection(e.target.value)}
                      >
                        <option value="both">{t('settingsHub.google.syncBoth')}</option>
                        <option value="nixvet_to_google">{t('settingsHub.google.syncToGoogle')}</option>
                        <option value="google_to_nixvet">{t('settingsHub.google.syncToNixvet')}</option>
                      </select>
                        <p className="text-xs text-muted-foreground/60 mt-1">
                        {t('settingsHub.google.syncBidirectionalNote')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={handleGoogleSaveCalendar} disabled={googleLoading} className="bg-primary">
                        {t('settingsHub.google.saveButton')}
                      </Button>
                      <Button onClick={handleForceSync} disabled={forceSyncing} variant="outline">
                        {forceSyncing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        {t('settingsHub.google.syncNowButton')}
                      </Button>
                    </div>
                    {googleStatus.lastSyncAt && (
                      <p className="text-xs text-muted-foreground/60">
                        {t('settingsHub.google.lastSyncLabel')} {new Date(googleStatus.lastSyncAt).toLocaleString('pt-BR')}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm md:col-span-2">
          <CardHeader>
            <CardTitle>{t('settingsHub.system.title')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row sm:items-start sm:gap-10 gap-4">
              <div>
                <h4 className="font-bold text-foreground">{t('settingsHub.system.versionLabel')}</h4>
                <p className="text-muted-foreground">v1.0.0</p>
              </div>
              <div className="sm:border-l sm:border-border sm:pl-10 flex-1 min-w-0">
                <h4 className="font-bold text-foreground">{t('settingsHub.system.tenantIdLabel')}</h4>
                <p className="text-muted-foreground font-mono text-xs bg-muted p-2 rounded break-all mt-1">
                  {typeof window !== 'undefined' ? localStorage.getItem('tenantId') : t('settingsHub.system.loadingLabel')}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {isSuperAdmin && (
          <Card className="shadow-sm md:col-span-2">
            <CardHeader>
              <CardTitle>{t('settingsHub.newClinic.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-4">
                {t('settingsHub.newClinic.descriptionPrefix')} <strong>{t('settingsHub.newClinic.descriptionStrong')}</strong>{' '}
                {t('settingsHub.newClinic.descriptionSuffix')}
              </p>
              <form onSubmit={handleSubmitTenant(onCreateTenant)} className="max-w-md flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label>{t('settingsHub.newClinic.nameLabel')}</Label>
                  <Input {...registerTenant('name', { required: true })} placeholder={t('settingsHub.newClinic.namePlaceholder')} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t('settingsHub.newClinic.codeLabel')}</Label>
                  <Input {...registerTenant('code', { required: true })} placeholder={t('settingsHub.newClinic.codePlaceholder')} />
                </div>
                <Separator />
                <p className="text-xs text-muted-foreground">{t('settingsHub.newClinic.firstUserLabel')}</p>
                <div className="flex flex-col gap-1.5">
                  <Label>{t('settingsHub.newClinic.userNameLabel')}</Label>
                  <Input {...registerTenant('initialUserName')} placeholder={t('settingsHub.newClinic.userNamePlaceholder')} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t('settingsHub.newClinic.emailLabel')}</Label>
                  <Input {...registerTenant('initialUserEmail')} type="email" placeholder={t('settingsHub.newClinic.emailPlaceholder')} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t('settingsHub.newClinic.passwordLabel')}</Label>
                  <Input {...registerTenant('initialUserPassword')} type="password" placeholder={t('settingsHub.newClinic.passwordPlaceholder')} />
                </div>
                <div>
                  <Button type="submit" disabled={creatingTenant} className="bg-primary">
                    {creatingTenant ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4 mr-2" />
                    )}
                    {t('settingsHub.newClinic.createButton')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
