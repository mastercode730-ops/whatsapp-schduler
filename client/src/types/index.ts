export interface Contact {
  id: number;
  name: string;
  phone: string;
  raw_phone: string;
  zone: string;
  district: string;
  assembly: string;
  body: string;
  wing: string;
  designation: string;
  designation_local: string;
  tags: string;
  status: 'active' | 'opted_out';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ContactFacets {
  zones: string[];
  districts: string[];
  assemblies: string[];
  bodies: string[];
  wings: string[];
  counts: {
    total: number;
    active: number;
    optedOut: number;
  };
}

export interface TemplateButton {
  id: string;
  type: 'quick_reply' | 'url' | 'call';
  label: string;
  value: string;
}

export interface MessageTemplate {
  id: number;
  name: string;
  category: 'announcement' | 'marketing' | 'utility' | 'event';
  header_type: 'none' | 'text' | 'image' | 'audio' | 'video' | 'document';
  header_text: string;
  media_url: string;
  media_name: string;
  audio_url: string;
  audio_name: string;
  body_text: string;
  footer_text: string;
  buttons: TemplateButton[];
  link_preview: boolean;
  created_at: string;
  updated_at: string;
}

export interface AudienceFilter {
  zone?: string;
  district?: string;
  assembly?: string;
  body?: string;
  wing?: string;
  search?: string;
}

export interface Campaign {
  id: number;
  name: string;
  template_id: number;
  template_name?: string;
  template_header_type?: string;
  audience_type: 'all' | 'filter' | 'manual';
  audience_filter: AudienceFilter;
  manual_contact_ids: number[];
  scheduled_at: string;
  timezone: string;
  recurrence: 'once' | 'daily' | 'weekly';
  rate_limit_per_sec: number;
  status: 'scheduled' | 'running' | 'paused' | 'completed' | 'partial' | 'failed' | 'cancelled';
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  started_at?: string;
  completed_at?: string;
  last_error?: string;
  created_at: string;
  updated_at: string;
}

export interface CampaignLog {
  id: number;
  campaign_id: number;
  contact_id: number | null;
  phone: string;
  contact_name: string;
  status: 'queued' | 'sent' | 'failed';
  rendered_body: string;
  provider: string;
  provider_message_id: string;
  error_message: string;
  sent_at: string | null;
  created_at: string;
}

export interface DashboardData {
  kpis: {
    totalContacts: number;
    activeContacts: number;
    totalTemplates: number;
    scheduledCampaigns: number;
    runningCampaigns: number;
    completedCampaigns: number;
    totalMessagesSent: number;
    totalMessagesFailed: number;
    deliveryRate: number;
  };
  provider: string;
  worker: {
    isRunning: boolean;
    lastHeartbeat: string;
    activeCampaignIds: number[];
  };
  upcoming: Campaign[];
  recentCampaigns: Campaign[];
  topDistricts: { name: string; count: number }[];
  dailyStats: { day: string; sent: number; failed: number }[];
}

export interface WaQrStatus {
  status: 'disconnected' | 'connecting' | 'qr_ready' | 'connected';
  qrDataUrl: string;
  connectedPhone: string;
  connectedName: string;
  connectedAt: string;
  lastError: string;
  hasSavedSession: boolean;
}

export interface AppSettings {
  provider: 'whatsapp_qr' | 'simulator' | 'meta_cloud' | 'webhook';
  default_country_code: string;
  meta_phone_number_id: string;
  meta_business_account_id: string;
  meta_access_token: string;
  meta_api_version: string;
  webhook_url: string;
  webhook_auth_header: string;
  simulator_failure_rate: string;
  simulator_delay_ms: string;
  default_rate_limit: string;
  qr_min_delay_sec: string;
  qr_max_delay_sec: string;
  qr_batch_size: string;
  qr_batch_pause_sec: string;
}

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  role: 'superadmin' | string;
}

export type NavTab = 'dashboard' | 'contacts' | 'templates' | 'scheduler' | 'settings';
