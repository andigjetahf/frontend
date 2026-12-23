'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type {
  AdminChallenge,
  AutoCheckConfig,
  AutoCheckType,
  ChallengeBackupSnapshot,
  ChallengeLink,
  ChallengeRestoreMode,
  ChallengeRestoreResponse,
  ChallengeRuntime,
  ConnectionType,
  ProxmoxNode,
  TeamType,
  VerificationType,
} from '@/types';
import {
  getAdminChallenges,
  createAdminChallenge,
  updateAdminChallenge,
  deleteAdminChallenge,
  downloadChallengesBackupCsv,
  getChallengeBackupSnapshots,
  restoreChallengesFromCsv,
  getProxmoxNodes,
  getProxmoxTemplates,
  getProxmoxStorages,
} from '@/lib/backendApi';
import { DIFFICULTY_LEVELS, normalizeDifficultyOption } from '@/lib/difficulty';
import { getSafeChallengeLinks, validateChallengeLinksForForm } from '@/lib/challengeLinks';
import { formatVerificationTypeLabel } from '@/lib/formatHistory';
import { TEAM_ORDER, TEAM_META } from '@/lib/teamMeta';
import clsx from 'clsx';

interface ChallengeManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChallengeCountChanged?: () => void;
  onOpenSiaKnowledge?: (challengeSlug: string) => void;
}

interface ChallengeFormData {
  name: string;
  slug: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
  targetTeam: TeamType | '';
  isEnabled: boolean;
  runtimeType: ChallengeRuntime;
  proxmoxNode: string;
  templateNode: string;
  templateId: number;
  cpuCores: number;
  ramMB: number;
  diskGB: number;
  storagePool: string;
  connectionType: ConnectionType;
  dockerImage: string;
  internalPort: number;
  links: ChallengeLink[];
  verificationType: VerificationType;
  flag: string;
  dynamicFlag: boolean;
  flagCaseSensitive: boolean;
  autoCheckType: AutoCheckType;
  autoCheckConfig: AutoCheckConfig;
  manualInstructions: string;
}

function ChallengeFormFields({
  formData,
  setFormData,
  liveNodes,
  liveTemplates,
  liveStorages,
  onRefreshProxmox,
}: {
  formData: ChallengeFormData;
  setFormData: React.Dispatch<React.SetStateAction<ChallengeFormData>>;
  liveNodes: ProxmoxNode[];
  liveTemplates: any[];
  liveStorages: string[];
  onRefreshProxmox: () => void;
}) {
  const [manualTemplateMode, setManualTemplateMode] = useState(false);

  const storageOptions = useMemo(() => {
    const merged = new Set<string>(['TrueNas', 'local-lvm', 'local', ...liveStorages]);
    return Array.from(merged);
  }, [liveStorages]);

  const matchingTemplates = useMemo(() => {
    return liveTemplates.filter((t) => {
      if (formData.runtimeType === 'PROXMOX_CT' && t.type !== 'PROXMOX_CT') return false;
      if (formData.runtimeType === 'PROXMOX_VM' && t.type !== 'PROXMOX_VM') return false;
      if (formData.proxmoxNode && formData.proxmoxNode !== 'AUTO') {
        return t.node === formData.proxmoxNode;
      }
      return true;
    });
  }, [liveTemplates, formData.runtimeType, formData.proxmoxNode]);

  const selectableTemplates = useMemo(() => {
    if (matchingTemplates.length > 0) return matchingTemplates;
    return liveTemplates.filter(
      (t) =>
        (formData.runtimeType === 'PROXMOX_CT' && t.type === 'PROXMOX_CT') ||
        (formData.runtimeType === 'PROXMOX_VM' && t.type === 'PROXMOX_VM') ||
        liveTemplates.length > 0
    );
  }, [matchingTemplates, liveTemplates, formData.runtimeType]);

  const applyTemplateSelection = (vmid: number) => {
    const selectedTpl = liveTemplates.find((t) => Number(t.vmid) === vmid);
    if (selectedTpl) {
      setFormData((prev) => ({
        ...prev,
        templateId: vmid,
        templateNode: selectedTpl.node || prev.templateNode,
        runtimeType: selectedTpl.type || prev.runtimeType,
        cpuCores: selectedTpl.maxcpu || prev.cpuCores,
        ramMB: selectedTpl.maxmemMB || prev.ramMB,
        diskGB: selectedTpl.maxdiskGB || prev.diskGB,
      }));
    } else {
      setFormData((prev) => ({ ...prev, templateId: vmid }));
    }
  };

  const selectedNodeTelemetry = liveNodes.find((n) => n.id === formData.proxmoxNode);
  const selectedTemplateObj = liveTemplates.find(
    (t) => Number(t.vmid) === Number(formData.templateId)
  );

  const inputCls =
    'w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15 transition-all';

  return (
    <div className="space-y-4 text-xs">
      {/* Basic Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Emri i Sfidës *</label>
          <input
            type="text"
            required
            placeholder="p.sh. OWASP Juice Shop Lab"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Slug (Opsionale)</label>
          <input
            type="text"
            placeholder="p.sh. juice-shop-lab"
            value={formData.slug}
            onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className="block font-semibold text-slate-700 mb-1">Përshkrimi i Sfidës *</label>
        <textarea
          required
          rows={2}
          placeholder="Përshkruaj laboratorin, objektivat dhe flamurin..."
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          className={inputCls}
        />
      </div>

      {/* SECTION 1: PROXMOX PROVISIONING / HARDWARE */}
      <div className="border border-sky-200 rounded-2xl p-4 bg-sky-50/50 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[#005073] text-xs uppercase tracking-wider">
            ⚙ Konfigurimi i Ambientit &amp; Hardware (Datacenter CHF1)
          </span>
          <button
            type="button"
            onClick={onRefreshProxmox}
            className="text-xs font-semibold text-[#005073] hover:text-[#049FD9] hover:underline"
          >
            ↻ Rifresko nga Proxmox
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* 1. Runtime Type */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Lloji i Ambientit *</label>
            <select
              value={formData.runtimeType}
              onChange={(e) => {
                const nextRuntime = e.target.value as ChallengeRuntime;
                const nextTpl = liveTemplates.find((t) => t.type === nextRuntime);
                setFormData((prev) => ({
                  ...prev,
                  runtimeType: nextRuntime,
                  templateId: nextTpl ? nextTpl.vmid : prev.templateId,
                  templateNode: nextTpl ? nextTpl.node : prev.templateNode,
                }));
              }}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-[#005073] font-bold focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
            >
              <option value="PROXMOX_CT">LXC Container (CT)</option>
              <option value="PROXMOX_VM">QEMU VM</option>
              <option value="DOCKER">Docker (Container Host 119)</option>
            </select>
          </div>

          {/* 2. Proxmox Node */}
          {formData.runtimeType !== 'DOCKER' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Nyja Proxmox *</label>
                {formData.proxmoxNode === 'AUTO' ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-[#005073] border border-sky-200">
                    ⚡ SMART AUTO
                  </span>
                ) : selectedNodeTelemetry ? (
                  <span
                    className={clsx(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                      selectedNodeTelemetry.status === 'online'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    )}
                  >
                    ● {selectedNodeTelemetry.status === 'online' ? 'ONLINE' : 'OFFLINE'}
                  </span>
                ) : null}
              </div>
              <select
                value={formData.proxmoxNode}
                onChange={(e) => {
                  const nextNode = e.target.value;
                  if (nextNode === 'AUTO') {
                    setFormData((prev) => ({ ...prev, proxmoxNode: 'AUTO' }));
                    return;
                  }
                  const matchingTpls = liveTemplates.filter(
                    (t) => t.node === nextNode && t.type === formData.runtimeType
                  );
                  if (matchingTpls.length > 0) {
                    const firstTpl = matchingTpls[0];
                    setFormData((prev) => ({
                      ...prev,
                      proxmoxNode: nextNode,
                      templateId: firstTpl.vmid,
                      templateNode: firstTpl.node,
                      cpuCores: firstTpl.maxcpu || prev.cpuCores,
                      ramMB: firstTpl.maxmemMB || prev.ramMB,
                      diskGB: firstTpl.maxdiskGB || prev.diskGB,
                    }));
                  } else {
                    setFormData((prev) => ({ ...prev, proxmoxNode: nextNode }));
                  }
                }}
                className={clsx(inputCls, 'font-semibold')}
              >
                <option value="AUTO">
                  AUTO — Zgjidh automatikisht nyjen më të mirë (
                  {liveNodes.length > 0 ? liveNodes.map((n) => n.id).join(' / ') : 'klasteri Proxmox'}
                  )
                </option>
                {liveNodes.map((n) => {
                  const isOnline = n.status !== 'offline';
                  const cpuStr = n.cpuPercent !== undefined ? ` | CPU ${n.cpuPercent}%` : '';
                  const ramStr =
                    n.freeRamMB !== undefined
                      ? ` | ${(n.freeRamMB / 1024).toFixed(1)}GB lirë`
                      : '';
                  return (
                    <option key={n.id} value={n.id}>
                      {n.id} ({isOnline ? 'Online' : 'Offline'}
                      {cpuStr}
                      {ramStr})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* 3. Template ID OR Docker Image */}
          {formData.runtimeType === 'DOCKER' ? (
            <div className="space-y-2">
              <label className="block font-semibold text-slate-700 mb-1">Docker Image *</label>
              <input
                type="text"
                required
                placeholder="p.sh. jwt-casino:v1.0 ose bkimminich/juice-shop:v16.0.0"
                value={formData.dockerImage}
                onChange={(e) => setFormData({ ...formData, dockerImage: e.target.value })}
                className={inputCls}
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      name: prev.name || 'JWTCasino — Red Team (Scavenger Hunt)',
                      slug: prev.slug || 'jwt-casino-red',
                      description:
                        prev.description ||
                        'Eksploroni portalin e kazinosë me autentikim JWT (Red Team Scavenger Hunt) dhe merrni flag-un dinamik.',
                      category: 'Web Security',
                      difficulty: 'Medium',
                      points: 500,
                      targetTeam: 'RED',
                      runtimeType: 'DOCKER',
                      proxmoxNode: 'AUTO',
                      connectionType: 'HTTP',
                      dockerImage: 'jwt-casino:v1.0',
                      internalPort: 3000,
                      cpuCores: 1,
                      ramMB: 512,
                      diskGB: 8,
                      verificationType: 'FLAG',
                      dynamicFlag: true,
                      flag: prev.flag || 'CTF{jwt_casino_red}',
                    }))
                  }
                  className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-600 hover:text-white transition-colors"
                >
                  ⚡ Preset: JWTCasino Red
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      name: prev.name || 'JWTCasino — Blue Team (SOC Scavenger Hunt)',
                      slug: prev.slug || 'jwt-casino-blue',
                      description:
                        prev.description ||
                        'Hetoni incidentin e sigurisë në portalin SOC të JWTCasino (/soc) dhe verifikoni rregullat mbrojtëse për flag-un dinamik.',
                      category: 'Web Security',
                      difficulty: 'Medium',
                      points: 500,
                      targetTeam: 'BLUE',
                      runtimeType: 'DOCKER',
                      proxmoxNode: 'AUTO',
                      connectionType: 'HTTP',
                      dockerImage: 'jwt-casino:v1.0',
                      internalPort: 3000,
                      cpuCores: 1,
                      ramMB: 512,
                      diskGB: 8,
                      verificationType: 'FLAG',
                      dynamicFlag: true,
                      flag: prev.flag || 'CTF{jwt_casino_blue}',
                    }))
                  }
                  className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-sky-50 text-[#005073] border border-sky-200 hover:bg-[#005073] hover:text-white transition-colors"
                >
                  ⚡ Preset: JWTCasino Blue
                </button>
              </div>
            </div>
          ) : (
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">
                  Template ID (p.sh. 101, 102...) *
                </label>
                <button
                  type="button"
                  onClick={() => setManualTemplateMode((m) => !m)}
                  className="text-xs font-semibold text-[#005073] hover:underline"
                >
                  {manualTemplateMode ? 'Zgjidh nga Lista' : 'Shkruaj ID Manualisht'}
                </button>
              </div>

              {manualTemplateMode || selectableTemplates.length === 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    min={100}
                    max={999999}
                    value={formData.templateId}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        templateId: parseInt(e.target.value, 10) || 101,
                      })
                    }
                    className={clsx(inputCls, 'font-bold font-mono')}
                  />
                  <select
                    value={formData.templateNode || liveNodes[0]?.id || 'pms1'}
                    onChange={(e) => setFormData({ ...formData, templateNode: e.target.value })}
                    className={inputCls}
                  >
                    {liveNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        Burimi në {n.id} ({n.status === 'offline' ? 'Offline' : 'Online'})
                      </option>
                    ))}
                    {formData.templateNode &&
                      !liveNodes.some((n) => n.id === formData.templateNode) && (
                        <option value={formData.templateNode}>
                          Burimi në {formData.templateNode}
                        </option>
                      )}
                  </select>
                </div>
              ) : (
                <select
                  value={formData.templateId || ''}
                  onChange={(e) => applyTemplateSelection(parseInt(e.target.value, 10) || 101)}
                  className={clsx(inputCls, 'font-semibold')}
                >
                  {formData.templateId > 0 &&
                    !selectableTemplates.some(
                      (t) => Number(t.vmid) === Number(formData.templateId)
                    ) && (
                      <option value={formData.templateId}>
                        ID: {formData.templateId} (Konfiguruar manualisht —{' '}
                        {formData.templateNode || 'auto'})
                      </option>
                    )}
                  {selectableTemplates.map((tpl) => (
                    <option key={`${tpl.node}-${tpl.vmid}`} value={tpl.vmid}>
                      {tpl.isTemplate
                        ? '★ TEMPLATE | '
                        : tpl.status === 'running'
                        ? '● RUNNING | '
                        : '○ '}
                      ID: {tpl.vmid} — {tpl.name} [{tpl.type === 'PROXMOX_CT' ? 'LXC' : 'VM'}] |{' '}
                      {tpl.maxcpu} Cores · {tpl.maxmemMB} MB · {tpl.maxdiskGB} GB (nyja: {tpl.node})
                    </option>
                  ))}
                </select>
              )}

              {selectedTemplateObj &&
                !selectedTemplateObj.isTemplate &&
                selectedTemplateObj.status === 'running' &&
                formData.runtimeType === 'PROXMOX_CT' && (
                  <div className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    ⚠ Kujdes: CT {selectedTemplateObj.vmid} ({selectedTemplateObj.name}) është duke
                    punuar (running) dhe jo Template. Rekomandohet një Template (p.sh. CT 101) ose
                    ndaloje CT-në në Proxmox.
                  </div>
                )}

              <span className="text-[11px] text-slate-500 mt-1.5 block">
                ✓ Kur zgjidhet AUTO ose nyje tjetër, ChallengeHoste klonon Template ID{' '}
                {formData.templateId} nga nyja burimore ({formData.templateNode || 'auto'}) drejt
                nyjes optimale të studentit, e nis dhe e shton në HA.
              </span>
            </div>
          )}
        </div>

        {/* HARDWARE SPECS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">CPU Cores</label>
            <select
              value={formData.cpuCores}
              onChange={(e) =>
                setFormData({ ...formData, cpuCores: parseInt(e.target.value, 10) || 1 })
              }
              className={inputCls}
            >
              <option value={1}>1 Core</option>
              <option value={2}>2 Cores</option>
              <option value={4}>4 Cores</option>
              <option value={8}>8 Cores</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">RAM (MB)</label>
            <select
              value={formData.ramMB}
              onChange={(e) =>
                setFormData({ ...formData, ramMB: parseInt(e.target.value, 10) || 1024 })
              }
              className={inputCls}
            >
              <option value={512}>512 MB</option>
              <option value={1024}>1024 MB (1GB)</option>
              <option value={2048}>2048 MB (2GB)</option>
              <option value={4096}>4096 MB (4GB)</option>
              <option value={8192}>8192 MB (8GB)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Disk (GB)</label>
            <input
              type="number"
              min={4}
              max={500}
              value={formData.diskGB}
              onChange={(e) =>
                setFormData({ ...formData, diskGB: parseInt(e.target.value, 10) || 8 })
              }
              className={inputCls}
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Storage Pool</label>
            <select
              value={formData.storagePool}
              onChange={(e) => setFormData({ ...formData, storagePool: e.target.value })}
              className={inputCls}
            >
              {storageOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* SECTION 2: CONNECTION & CTF PARAMS */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Lidhja *</label>
          <select
            value={formData.connectionType}
            onChange={(e) => {
              const nextConn = e.target.value as ConnectionType;
              setFormData((prev) => ({
                ...prev,
                connectionType: nextConn,
                internalPort:
                  nextConn === 'SSH' && prev.internalPort === 3000
                    ? 22
                    : nextConn === 'HTTP' && prev.internalPort === 22
                    ? 3000
                    : prev.internalPort,
              }));
            }}
            className={inputCls}
          >
            <option value="HTTP">HTTP (Web)</option>
            <option value="SSH">SSH (Terminal)</option>
            <option value="TCP">TCP (Port)</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Porta *</label>
          <input
            type="number"
            required
            min={1}
            max={65535}
            value={formData.internalPort}
            onChange={(e) =>
              setFormData({ ...formData, internalPort: parseInt(e.target.value, 10) || 3000 })
            }
            className={inputCls}
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Kategoria</label>
          <select
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            className={inputCls}
          >
            <option value="Web Security">Web Security</option>
            <option value="Network">Network</option>
            <option value="Privilege Escalation">Privilege Escalation</option>
            <option value="Reverse Engineering">Reverse Engineering</option>
            <option value="Forensics">Forensics</option>
            <option value="Cryptography">Cryptography</option>
            <option value="Misc">Misc</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Vështirësia</label>
          <select
            value={formData.difficulty}
            onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
            className={inputCls}
          >
            {DIFFICULTY_LEVELS.map((diff) => (
              <option key={diff} value={diff}>
                {diff}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Pikët Bazë *</label>
          <input
            type="number"
            required
            min={0}
            max={50000}
            value={formData.points}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              setFormData({ ...formData, points: isNaN(val) ? 0 : Math.max(0, val) });
            }}
            className={clsx(inputCls, 'font-bold text-[#007B3D]')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Ekipi i Dedikuar (Opsionale)
          </label>
          <select
            value={formData.targetTeam}
            onChange={(e) =>
              setFormData({
                ...formData,
                targetTeam: (e.target.value as TeamType | '') || '',
              })
            }
            className={inputCls}
          >
            <option value="">Të Gjitha Ekipet (Publike)</option>
            {TEAM_ORDER.map((t) => (
              <option key={t} value={t}>
                {TEAM_META[t].label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Nëse caktoni një ekip specifik (Red, Purple ose Blue Team), kjo sfidë është e
            dukshme dhe e luajtshme vetëm për pjesëtarët e atij ekipi.
          </p>
        </div>
      </div>

      {/* SECTION 3: EXTRA LINKS (FORMS / INFO) */}
      <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-bold text-slate-800 text-xs">
              Link-e Shtesë (Formularë &amp; Informacione)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Shto një ose më shumë link-e ku studenti mund të plotësojë formular ose të lexojë informacione shtesë.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setFormData((prev) => ({
                ...prev,
                links: [...prev.links, { label: '', url: '' }],
              }))
            }
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white border border-sky-200 px-3 py-1.5 rounded-xl transition-colors shrink-0 self-start sm:self-center"
          >
            <span>+ Shto Link</span>
          </button>
        </div>

        {formData.links.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[11px] text-slate-500">
            Nuk ka link-e të shtuara. Kliko <strong>+ Shto Link</strong> për të shtuar formularë (p.sh. Google Forms) ose udhëzues.
          </div>
        ) : (
          <div className="space-y-2">
            {formData.links.map((lnk, index) => (
              <div
                key={index}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5"
              >
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    placeholder="Emri (p.sh. Formulari / Udhëzues)"
                    value={lnk.label}
                    onChange={(e) => {
                      const next = [...formData.links];
                      next[index] = { ...next[index], label: e.target.value };
                      setFormData({ ...formData, links: next });
                    }}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-7">
                  <input
                    type="url"
                    placeholder="https://forms.gle/... ose https://..."
                    value={lnk.url}
                    onChange={(e) => {
                      const next = [...formData.links];
                      next[index] = { ...next[index], url: e.target.value };
                      setFormData({ ...formData, links: next });
                    }}
                    className={clsx(inputCls, 'font-mono')}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    title="Hiq link-un"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        links: prev.links.filter((_, idx) => idx !== index),
                      }))
                    }
                    className="w-full sm:w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-bold text-xs flex items-center justify-center transition-colors"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 4: VERIFICATION & SCORING METHOD */}
      <div className="border border-emerald-200 rounded-2xl p-4 bg-emerald-50/40 space-y-3.5">
        <div>
          <div className="font-bold text-[#007B3D] text-xs uppercase tracking-wider">
            Verifikimi i Zgjidhjes &amp; Dhënia e Pikëve
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Zgjidh si e dallon platforma kur studenti e ka kryer sfidën. Kur pikët jepen automatikisht, sistemi llogarit pikët sipas <strong>Teorisë së Lojërave</strong> (tentativat, koha e shtuar, dhe zgjidhjet e mëparshme).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              {
                value: 'FLAG' as VerificationType,
                title: '1. Flag CTF',
                desc: 'Flag statik ose dinamik per instancë.',
              },
              {
                value: 'AUTO_CHECK' as VerificationType,
                title: '2. Kontroll Automatik',
                desc: 'HTTP API, Webhook ose Komandë.',
              },
              {
                value: 'MANUAL' as VerificationType,
                title: '3. Vlerësim Manual',
                desc: 'Studenti dërgon provë, Admini aprovon.',
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFormData((prev) => ({ ...prev, verificationType: opt.value }))}
              className={clsx(
                'text-left rounded-xl p-2.5 border transition-all',
                formData.verificationType === opt.value
                  ? 'border-[#007B3D] bg-white ring-2 ring-[#007B3D]/20 text-slate-900 shadow-sm'
                  : 'border-slate-200 bg-white/70 text-slate-600 hover:border-slate-300'
              )}
            >
              <div className="font-bold text-xs">{opt.title}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{opt.desc}</div>
            </button>
          ))}
        </div>

        {formData.verificationType === 'FLAG' && (
          <div className="space-y-3 bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.dynamicFlag}
                  onChange={(e) => setFormData({ ...formData, dynamicFlag: e.target.checked })}
                  className="rounded border-slate-300 text-[#007B3D]"
                />
                <span>Flag Dinamik unik për çdo instancë (CTF_FLAG)</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.flagCaseSensitive}
                  onChange={(e) => setFormData({ ...formData, flagCaseSensitive: e.target.checked })}
                  className="rounded border-slate-300 text-[#007B3D]"
                />
                <span>Ndjeshëm ndaj Case (A vs a)</span>
              </label>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {formData.dynamicFlag
                  ? 'Prefiksi i Flag-ut Dinamik (opsionale)'
                  : 'Flag-u i Saktë *'}
              </label>
              <input
                type="text"
                required={!formData.dynamicFlag}
                placeholder={
                  formData.dynamicFlag
                    ? 'p.sh. CTF{sqli_lab} -> gjenerohet CTF{sqli_lab_student_ab12cd}'
                    : 'p.sh. CTF{web_master_2026}'
                }
                value={formData.flag}
                onChange={(e) => setFormData({ ...formData, flag: e.target.value })}
                className={clsx(inputCls, 'font-mono')}
              />
              {formData.dynamicFlag && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Te Docker injektohet si variabël ambienti <code className="font-mono">CTF_FLAG</code>; te QEMU VM me Guest Agent shkruhet edhe te{' '}
                  <code className="font-mono">/etc/ctf-verify.env</code>.
                </p>
              )}
            </div>
          </div>
        )}

        {formData.verificationType === 'AUTO_CHECK' && (
          <div className="space-y-3 bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mekanizmi i Kontrollit Automatik
                </label>
                <select
                  value={formData.autoCheckType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      autoCheckType: e.target.value as AutoCheckType,
                    })
                  }
                  className={inputCls}
                >
                  <option value="HTTP_API">HTTP / API Probe (p.sh. OWASP Juice Shop ose /verify)</option>
                  <option value="WEBHOOK">Webhook Callback nga Lab-i (POST /api/verify/webhook)</option>
                  <option value="EXEC_COMMAND">Komandë brenda Docker / QEMU VM (Exit Code 0)</option>
                </select>
              </div>

              {formData.autoCheckType === 'HTTP_API' && (
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      autoCheckConfig: {
                        path: '/api/Challenges',
                        method: 'GET',
                        expectedStatus: 200,
                        juiceShopMode: true,
                        juiceShopMinSolved: 1,
                      },
                    }))
                  }
                  className="text-[11px] font-bold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white border border-sky-200 px-3 py-1.5 rounded-xl transition-colors self-end"
                >
                  ⚡ Ngarko Preset: OWASP Juice Shop
                </button>
              )}
            </div>

            {formData.autoCheckType === 'HTTP_API' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Method</label>
                    <select
                      value={formData.autoCheckConfig.method || 'GET'}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          autoCheckConfig: {
                            ...formData.autoCheckConfig,
                            method: e.target.value as 'GET' | 'POST',
                          },
                        })
                      }
                      className={inputCls}
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Endpoint Path *</label>
                    <input
                      type="text"
                      placeholder="/api/Challenges ose /verify"
                      value={formData.autoCheckConfig.path || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          autoCheckConfig: { ...formData.autoCheckConfig, path: e.target.value },
                        })
                      }
                      className={clsx(inputCls, 'font-mono')}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">HTTP Status i Pritur</label>
                    <input
                      type="number"
                      min={100}
                      max={599}
                      value={formData.autoCheckConfig.expectedStatus ?? 200}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          autoCheckConfig: {
                            ...formData.autoCheckConfig,
                            expectedStatus: parseInt(e.target.value, 10) || 200,
                          },
                        })
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.autoCheckConfig.juiceShopMode)}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        autoCheckConfig: {
                          ...formData.autoCheckConfig,
                          juiceShopMode: e.target.checked,
                          path: e.target.checked && !formData.autoCheckConfig.path ? '/api/Challenges' : formData.autoCheckConfig.path,
                        },
                      })
                    }
                    className="rounded border-slate-300 text-[#007B3D]"
                  />
                  <span>Modaliteti OWASP Juice Shop (lexo zgjidhjet te /api/Challenges)</span>
                </label>

                {formData.autoCheckConfig.juiceShopMode ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Min. Sfida të Zgjidhura
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={formData.autoCheckConfig.juiceShopMinSolved ?? 1}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoCheckConfig: {
                              ...formData.autoCheckConfig,
                              juiceShopMinSolved: parseInt(e.target.value, 10) || 1,
                            },
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Challenge Key Specifik (opsionale)
                      </label>
                      <input
                        type="text"
                        placeholder="p.sh. scoreBoardChallenge"
                        value={formData.autoCheckConfig.juiceShopChallengeKey || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoCheckConfig: {
                              ...formData.autoCheckConfig,
                              juiceShopChallengeKey: e.target.value,
                            },
                          })
                        }
                        className={clsx(inputCls, 'font-mono')}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">JSON Path (ops.)</label>
                      <input
                        type="text"
                        placeholder="p.sh. solved ose data.ok"
                        value={formData.autoCheckConfig.jsonPath || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoCheckConfig: {
                              ...formData.autoCheckConfig,
                              jsonPath: e.target.value,
                            },
                          })
                        }
                        className={clsx(inputCls, 'font-mono')}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Vlera e Pritur</label>
                      <input
                        type="text"
                        placeholder="true ose ok"
                        value={formData.autoCheckConfig.expectedValue || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoCheckConfig: {
                              ...formData.autoCheckConfig,
                              expectedValue: e.target.value,
                            },
                          })
                        }
                        className={clsx(inputCls, 'font-mono')}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ose Përmban Tekstin</label>
                      <input
                        type="text"
                        placeholder="p.sh. VERIFIED_OK"
                        value={formData.autoCheckConfig.bodyContains || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoCheckConfig: {
                              ...formData.autoCheckConfig,
                              bodyContains: e.target.value,
                            },
                          })
                        }
                        className={clsx(inputCls, 'font-mono')}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {formData.autoCheckType === 'WEBHOOK' && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 space-y-1.5">
                <p className="font-semibold text-[#005073]">
                  Çdo instancë merr automatikisht <code className="font-mono">CTF_VERIFY_TOKEN</code> dhe{' '}
                  <code className="font-mono">CTF_WEBHOOK_URL</code>.
                </p>
                <p>
                  Lab-i mund të dërgojë <code className="font-mono">POST /api/verify/webhook</code> me:
                </p>
                <code className="block bg-[#0B253A] text-emerald-300 p-2 rounded-lg font-mono text-[10px] break-all">
                  curl -X POST &quot;$CTF_WEBHOOK_URL&quot; -H &quot;Content-Type: application/json&quot; -d &apos;&#123;&quot;token&quot;:&quot;&apos;$CTF_VERIFY_TOKEN&apos;&quot;&#125;&apos;
                </code>
              </div>
            )}

            {formData.autoCheckType === 'EXEC_COMMAND' && (
              <div className="space-y-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Komanda e Verifikimit brenda Lab-it (Exit Code 0 = Zgjidhur) *
                  </label>
                  <input
                    type="text"
                    placeholder="p.sh. test -f /var/www/html/fixed && echo SOLVED"
                    value={formData.autoCheckConfig.command || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        autoCheckConfig: {
                          ...formData.autoCheckConfig,
                          command: e.target.value,
                        },
                      })
                    }
                    className={clsx(inputCls, 'font-mono')}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Teksti i Pritur në Output (opsionale)
                  </label>
                  <input
                    type="text"
                    placeholder="p.sh. SOLVED"
                    value={formData.autoCheckConfig.expectedOutput || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        autoCheckConfig: {
                          ...formData.autoCheckConfig,
                          expectedOutput: e.target.value,
                        },
                      })
                    }
                    className={clsx(inputCls, 'font-mono')}
                  />
                </div>
                <p className="text-[11px] text-amber-700">
                  Shënim: Mbështetet për <strong>Docker</strong> dhe <strong>QEMU VM</strong> (me qemu-guest-agent); për LXC rekomandohet HTTP/API ose Webhook.
                </p>
              </div>
            )}
          </div>
        )}

        {formData.verificationType === 'MANUAL' && (
          <div className="space-y-2 bg-white border border-slate-200 rounded-xl p-3.5">
            <label className="block font-semibold text-slate-700">
              Udhëzime për Studentin (çfarë prove ose formulari duhet të dorëzojë)
            </label>
            <textarea
              rows={2}
              placeholder="p.sh. Plotëso formularin te linku më sipër dhe shkruaj këtu kodin e konfirmimit ose shënimet e zgjidhjes."
              value={formData.manualInstructions}
              onChange={(e) => setFormData({ ...formData, manualInstructions: e.target.value })}
              className={inputCls}
            />
          </div>
        )}
      </div>

      {/* SECTION 5: VISIBILITY (ENABLE / DISABLE) */}
      <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-bold text-slate-800 text-xs">
            Statusi për Përdoruesit (Enable / Disable)
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {formData.isEnabled
              ? 'Enable: Sfida është aktive dhe u shfaqet menjëherë studentëve.'
              : 'Disable: Sfida qëndron në pritje (e fshehur për studentët) deri sa të bëhet Enable.'}
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-300 bg-white overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => setFormData({ ...formData, isEnabled: true })}
            className={clsx(
              'px-3.5 py-2 text-xs font-bold transition-colors',
              formData.isEnabled
                ? 'bg-[#007B3D] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            ● Enable
          </button>
          <button
            type="button"
            onClick={() => setFormData({ ...formData, isEnabled: false })}
            className={clsx(
              'px-3.5 py-2 text-xs font-bold transition-colors border-l border-slate-200',
              !formData.isEnabled
                ? 'bg-amber-600 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            ⏸ Disable
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ChallengeManagementModal({
  isOpen,
  onClose,
  onChallengeCountChanged,
  onOpenSiaKnowledge,
}: ChallengeManagementModalProps) {
  const [challenges, setChallenges] = useState<AdminChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ENABLED' | 'DISABLED'>('ALL');
  const [teamFilter, setTeamFilter] = useState<'ALL' | 'PUBLIC' | TeamType>('ALL');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<AdminChallenge | null>(null);
  const [deletingChallenge, setDeletingChallenge] = useState<AdminChallenge | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // CSV Backup & Restore state
  const [backingUp, setBackingUp] = useState(false);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<ChallengeBackupSnapshot[]>([]);
  const [restoreSourceType, setRestoreSourceType] = useState<'file' | 'snapshot'>('file');
  const [restoreCsvText, setRestoreCsvText] = useState('');
  const [restoreFileName, setRestoreFileName] = useState('');
  const [selectedSnapshot, setSelectedSnapshot] = useState('');
  const [restoreMode, setRestoreMode] = useState<ChallengeRestoreMode>('upsert');
  const [restorePreview, setRestorePreview] = useState<ChallengeRestoreResponse | null>(null);
  const [restoreErrors, setRestoreErrors] = useState<string[]>([]);
  const [restoreLoading, setRestoreLoading] = useState(false);
  // Fallback cluster inventory shown only if CT 131 live discovery is offline; refreshed via getProxmox*() on open
  const [liveNodes, setLiveNodes] = useState<ProxmoxNode[]>([
    { id: 'pms1', name: 'pms1 (online)', status: 'online' },
    { id: 'pms2', name: 'pms2 (online)', status: 'online' },
    { id: 'pms3', name: 'pms3 (online)', status: 'online' },
  ]);
  const [liveTemplates, setLiveTemplates] = useState<any[]>([
    {
      vmid: 101,
      name: 'juice-shop-host-A',
      type: 'PROXMOX_CT',
      node: 'pms1',
      status: 'stopped',
      isTemplate: true,
      maxcpu: 1,
      maxmemMB: 1024,
      maxdiskGB: 8,
    },
  ]);
  const [liveStorages, setLiveStorages] = useState<string[]>(['TrueNas', 'local-lvm', 'local']);

  const defaultFormData: ChallengeFormData = {
    name: '',
    slug: '',
    description: '',
    category: 'Web Security',
    difficulty: 'Medium',
    points: 500,
    targetTeam: '',
    isEnabled: true,
    runtimeType: 'PROXMOX_CT',
    proxmoxNode: 'AUTO',
    templateNode: 'pms1',
    templateId: 101,
    cpuCores: 1,
    ramMB: 1024,
    diskGB: 8,
    storagePool: 'TrueNas',
    connectionType: 'HTTP',
    dockerImage: 'bkimminich/juice-shop:v16.0.0',
    internalPort: 3000,
    links: [],
    verificationType: 'FLAG',
    flag: '',
    dynamicFlag: false,
    flagCaseSensitive: true,
    autoCheckType: 'HTTP_API',
    autoCheckConfig: {},
    manualInstructions: '',
  };

  const [formData, setFormData] = useState<ChallengeFormData>(defaultFormData);

  const fetchChallenges = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [challengesData, nodesData, templatesData, storagesData] = await Promise.all([
        getAdminChallenges(),
        getProxmoxNodes().catch(() => []),
        getProxmoxTemplates().catch(() => []),
        getProxmoxStorages().catch(() => []),
      ]);
      setChallenges(challengesData);
      if (nodesData && nodesData.length > 0) setLiveNodes(nodesData);
      if (templatesData && templatesData.length > 0) setLiveTemplates(templatesData);
      if (storagesData && storagesData.length > 0) {
        setLiveStorages(storagesData.map((s: any) => s.storage));
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ngarkimi i listës së sfidave.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchChallenges();
    }
  }, [isOpen, fetchChallenges]);

  const filteredChallenges = useMemo(() => {
    return challenges.filter((c) => {
      const enabled = c.isEnabled !== false;
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ENABLED' && enabled) ||
        (statusFilter === 'DISABLED' && !enabled);
      const matchesDiff =
        difficultyFilter === 'ALL' ||
        c.difficulty.toLowerCase() === difficultyFilter.toLowerCase();
      const matchesTeam =
        teamFilter === 'ALL' ||
        (teamFilter === 'PUBLIC' ? !c.targetTeam : c.targetTeam === teamFilter);
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.difficulty.toLowerCase().includes(q) ||
        (c.targetTeam && c.targetTeam.toLowerCase().includes(q)) ||
        (c.dockerImage && c.dockerImage.toLowerCase().includes(q)) ||
        (c.proxmoxNode && c.proxmoxNode.toLowerCase().includes(q)) ||
        getSafeChallengeLinks(c.links).some(
          (l) => l.label.toLowerCase().includes(q) || l.url.toLowerCase().includes(q)
        ) ||
        c.description.toLowerCase().includes(q);
      return matchesStatus && matchesDiff && matchesTeam && matchesSearch;
    });
  }, [challenges, statusFilter, difficultyFilter, teamFilter, search]);

  const enabledCount = useMemo(
    () => challenges.filter((c) => c.isEnabled !== false).length,
    [challenges]
  );
  const disabledCount = challenges.length - enabledCount;

  const openAdd = () => {
    setFormData(defaultFormData);
    setFormError(null);
    setIsAddOpen(true);
  };

  const openEdit = (c: AdminChallenge) => {
    setEditingChallenge(c);
    setFormData({
      name: c.name,
      slug: c.slug,
      description: c.description,
      category: c.category,
      difficulty: normalizeDifficultyOption(c.difficulty, 'Medium'),
      points: c.points,
      targetTeam: (c.targetTeam as TeamType) || '',
      isEnabled: c.isEnabled !== false,
      runtimeType: (c.runtimeType as ChallengeRuntime) || 'PROXMOX_CT',
      proxmoxNode: c.proxmoxNode || 'AUTO',
      templateNode: c.templateNode || 'pms1',
      templateId: c.templateId || 101,
      cpuCores: c.cpuCores || 1,
      ramMB: c.ramMB || 1024,
      diskGB: c.diskGB || 8,
      storagePool: c.storagePool || 'local-lvm',
      connectionType: (c.connectionType as ConnectionType) || 'HTTP',
      dockerImage: c.dockerImage || 'bkimminich/juice-shop:v16.0.0',
      internalPort: c.internalPort || 3000,
      links: getSafeChallengeLinks(c.links).map((l) => ({ ...l })),
      verificationType: (c.verificationType as VerificationType) || 'FLAG',
      flag: c.flag || '',
      dynamicFlag: Boolean(c.dynamicFlag),
      flagCaseSensitive: c.flagCaseSensitive !== false,
      autoCheckType: (c.autoCheckType as AutoCheckType) || 'HTTP_API',
      autoCheckConfig: c.autoCheckConfig ? { ...c.autoCheckConfig } : {},
      manualInstructions: c.manualInstructions || '',
    });
    setFormError(null);
  };

  const validateChallengeFormBeforeSave = (): ChallengeLink[] | null => {
    if (!formData.name || !formData.description) {
      setFormError('Emri dhe përshkrimi janë të detyrueshëm.');
      return null;
    }
    const validatedLinks = validateChallengeLinksForForm(formData.links);
    if (validatedLinks.error) {
      setFormError(validatedLinks.error);
      return null;
    }
    if (formData.verificationType === 'FLAG' && !formData.dynamicFlag && !formData.flag.trim()) {
      setFormError('Shkruani Flag-un e saktë ose aktivizoni opsionin "Flag Dinamik".');
      return null;
    }
    if (formData.verificationType === 'AUTO_CHECK') {
      if (formData.autoCheckType === 'HTTP_API') {
        const p = (formData.autoCheckConfig.path || (formData.autoCheckConfig.juiceShopMode ? '/api/Challenges' : '')).trim();
        if (!p.startsWith('/') || p.startsWith('//')) {
          setFormError('Për Kontroll HTTP/API, Path-i duhet të fillojë me "/".');
          return null;
        }
      }
      if (formData.autoCheckType === 'EXEC_COMMAND' && !(formData.autoCheckConfig.command || '').trim()) {
        setFormError('Shkruani komandën e verifikimit për Kontrollin Automatik.');
        return null;
      }
    }
    return validatedLinks.links;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeLinks = validateChallengeFormBeforeSave();
    if (!safeLinks) return;
    setActionLoading(true);
    setFormError(null);
    try {
      await createAdminChallenge({
        ...formData,
        targetTeam: formData.targetTeam || null,
        links: safeLinks,
      });
      setIsAddOpen(false);
      await fetchChallenges();
      onChallengeCountChanged?.();
    } catch (err: any) {
      setFormError(
        err?.response?.data?.details || err?.response?.data?.error || 'Dështoi krijimi i sfidës.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChallenge) return;
    const safeLinks = validateChallengeFormBeforeSave();
    if (!safeLinks) return;
    setActionLoading(true);
    setFormError(null);
    try {
      await updateAdminChallenge(editingChallenge.id, {
        ...formData,
        targetTeam: formData.targetTeam || null,
        links: safeLinks,
      });
      setEditingChallenge(null);
      await fetchChallenges();
      onChallengeCountChanged?.();
    } catch (err: any) {
      setFormError(
        err?.response?.data?.details ||
          err?.response?.data?.error ||
          'Dështoi përditësimi i sfidës.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleEnabled = async (c: AdminChallenge) => {
    const nextState = c.isEnabled === false;
    setTogglingId(c.id);
    setError(null);
    try {
      await updateAdminChallenge(c.id, { isEnabled: nextState });
      await fetchChallenges();
      onChallengeCountChanged?.();
    } catch (err: any) {
      setError(
        err?.response?.data?.details ||
          err?.response?.data?.error ||
          'Dështoi ndryshimi i statusit Enable/Disable të sfidës.'
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingChallenge) return;
    setActionLoading(true);
    try {
      await deleteAdminChallenge(deletingChallenge.id);
      setDeletingChallenge(null);
      await fetchChallenges();
      onChallengeCountChanged?.();
    } catch (err: any) {
      setError(
        err?.response?.data?.details || err?.response?.data?.error || 'Dështoi fshirja e sfidës.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleBackupCsv = async () => {
    setBackingUp(true);
    setError(null);
    setStatusNotice(null);
    try {
      const downloadedName = await downloadChallengesBackupCsv();
      setStatusNotice(`BackUp u shkarkua dhe u ruajt me sukses: ${downloadedName}`);
    } catch (err: any) {
      setError(
        err?.response?.data?.error || 'Dështoi gjenerimi/shkarkimi i BackUp-it CSV të sfidave.'
      );
    } finally {
      setBackingUp(false);
    }
  };

  const runRestorePreview = useCallback(
    async (opts: {
      sourceType: 'file' | 'snapshot';
      csvText: string;
      snapshotName: string;
      mode: ChallengeRestoreMode;
    }) => {
      if (opts.sourceType === 'file' && !opts.csvText.trim()) {
        setRestorePreview(null);
        setRestoreErrors([]);
        return;
      }
      if (opts.sourceType === 'snapshot' && !opts.snapshotName) {
        setRestorePreview(null);
        setRestoreErrors([]);
        return;
      }

      setRestoreLoading(true);
      setRestoreErrors([]);
      try {
        const preview = await restoreChallengesFromCsv({
          ...(opts.sourceType === 'file'
            ? { csv: opts.csvText }
            : { backupFilename: opts.snapshotName }),
          mode: opts.mode,
          dryRun: true,
        });
        setRestorePreview(preview);
      } catch (err: any) {
        setRestorePreview(null);
        const rowErrs = err?.response?.data?.rowErrors;
        if (Array.isArray(rowErrs) && rowErrs.length > 0) {
          setRestoreErrors(rowErrs);
        } else {
          setRestoreErrors([
            err?.response?.data?.error || 'Skedari CSV nuk u lexua dot ose është i pavlefshëm.',
          ]);
        }
      } finally {
        setRestoreLoading(false);
      }
    },
    []
  );

  const openRestoreModal = async () => {
    setIsRestoreOpen(true);
    setRestoreSourceType('file');
    setRestoreCsvText('');
    setRestoreFileName('');
    setSelectedSnapshot('');
    setRestoreMode('upsert');
    setRestorePreview(null);
    setRestoreErrors([]);
    const list = await getChallengeBackupSnapshots();
    setSnapshots(list);
    if (list.length > 0) {
      setSelectedSnapshot(list[0].filename);
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRestoreSourceType('file');
    setRestoreFileName(file.name);
    setRestoreCsvText(text);
    await runRestorePreview({
      sourceType: 'file',
      csvText: text,
      snapshotName: selectedSnapshot,
      mode: restoreMode,
    });
  };

  const handleChangeRestoreMode = async (nextMode: ChallengeRestoreMode) => {
    setRestoreMode(nextMode);
    await runRestorePreview({
      sourceType: restoreSourceType,
      csvText: restoreCsvText,
      snapshotName: selectedSnapshot,
      mode: nextMode,
    });
  };

  const handleChangeRestoreSource = async (
    nextType: 'file' | 'snapshot',
    snapshotOverride?: string
  ) => {
    const snap = snapshotOverride ?? selectedSnapshot;
    setRestoreSourceType(nextType);
    if (snapshotOverride !== undefined) {
      setSelectedSnapshot(snapshotOverride);
    }
    await runRestorePreview({
      sourceType: nextType,
      csvText: restoreCsvText,
      snapshotName: snap,
      mode: restoreMode,
    });
  };

  const handleExecuteRestore = async () => {
    setRestoreLoading(true);
    setRestoreErrors([]);
    try {
      const res = await restoreChallengesFromCsv({
        ...(restoreSourceType === 'file'
          ? { csv: restoreCsvText }
          : { backupFilename: selectedSnapshot }),
        mode: restoreMode,
        dryRun: false,
      });
      setIsRestoreOpen(false);
      setStatusNotice(
        `Restore CSV u krye me sukses: ${res.createdCount} të krijuara, ${res.updatedCount} të përditësuara, ${res.skippedCount} të anashkaluara, ${res.deletedCount} të fshira.`
      );
      await fetchChallenges();
      onChallengeCountChanged?.();
    } catch (err: any) {
      const rowErrs = err?.response?.data?.rowErrors;
      if (Array.isArray(rowErrs) && rowErrs.length > 0) {
        setRestoreErrors(rowErrs);
      } else {
        setRestoreErrors([
          err?.response?.data?.details ||
            err?.response?.data?.error ||
            'Dështoi procesi i Restore nga CSV.',
        ]);
      }
    } finally {
      setRestoreLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#007B3D] text-white uppercase tracking-wider">
              Proxmox &amp; CTF
            </span>
            <div>
              <h2 className="text-lg font-bold">Drejtoriumi i Sfidave &amp; Hardware Specs</h2>
              <p className="text-xs text-slate-300">
                Përcakto llojin (CT/VM/Docker), nyjen (AUTO ose çdo nyje e klasterit), Template ID, CPU/RAM/Disk &amp; Lidhjen
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 transition-colors"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="flex items-center gap-3 w-full md:w-auto flex-1 flex-wrap">
            <input
              type="text"
              placeholder="Filtro sipas emrit, nyjes Proxmox, shabllonit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 w-full max-w-md focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
            />

            <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden flex-wrap">
              {(['ALL', ...DIFFICULTY_LEVELS] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficultyFilter(d)}
                  className={clsx(
                    'text-xs font-semibold px-3 py-1.5 transition-colors',
                    difficultyFilter === d
                      ? 'bg-[#0B253A] text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {d === 'ALL' ? 'Të Gjitha' : d}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden">
              {(
                [
                  { key: 'ALL', label: 'Status: Të Gjitha' },
                  { key: 'ENABLED', label: 'Aktive (Enable)' },
                  { key: 'DISABLED', label: 'Në Pritje (Disable)' },
                ] as const
              ).map((st) => (
                <button
                  key={st.key}
                  onClick={() => setStatusFilter(st.key)}
                  className={clsx(
                    'text-xs font-semibold px-3 py-1.5 transition-colors',
                    statusFilter === st.key
                      ? st.key === 'DISABLED'
                        ? 'bg-amber-600 text-white'
                        : st.key === 'ENABLED'
                        ? 'bg-[#007B3D] text-white'
                        : 'bg-[#0B253A] text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden flex-wrap">
              {(
                [
                  { key: 'ALL', label: 'Ekipi: Të Gjitha' },
                  { key: 'PUBLIC', label: 'Publike' },
                  ...TEAM_ORDER.map((t) => ({ key: t, label: TEAM_META[t].shortLabel })),
                ] as const
              ).map((tm) => (
                <button
                  key={tm.key}
                  onClick={() => setTeamFilter(tm.key)}
                  className={clsx(
                    'text-xs font-semibold px-3 py-1.5 transition-colors',
                    teamFilter === tm.key
                      ? 'bg-[#005073] text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {tm.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
            <button
              type="button"
              onClick={handleBackupCsv}
              disabled={backingUp}
              title="Shkarko kopjen rezervë të të gjitha sfidave në formatin CSV"
              className="text-xs font-semibold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white transition-colors px-3 py-2 rounded-xl border border-sky-200 disabled:opacity-50"
            >
              {backingUp ? 'Duke eksportuar...' : '⬇ BackUp (CSV)'}
            </button>
            <button
              type="button"
              onClick={openRestoreModal}
              title="Rivendos sfidat nga një skedar CSV BackUp ose snapshot në server"
              className="text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-600 hover:text-white transition-colors px-3 py-2 rounded-xl border border-amber-200"
            >
              ⬆ Restore (CSV)
            </button>
            <button
              onClick={() => fetchChallenges()}
              className="text-xs font-semibold text-slate-600 hover:text-[#005073] bg-white px-3 py-2 rounded-xl border border-slate-200 transition-colors"
            >
              ↻ Rifresko
            </button>
            <button
              onClick={openAdd}
              className="text-xs font-bold text-white bg-[#007B3D] hover:bg-[#006632] transition-all px-4 py-2 rounded-xl shadow-sm"
            >
              + Shto Sfidë të Re
            </button>
          </div>
        </div>

        {/* Status Notice */}
        {statusNotice && (
          <div className="mx-6 mt-4 p-3 border border-emerald-200 bg-emerald-50 rounded-xl text-emerald-800 text-xs flex items-center justify-between gap-2">
            <span>✓ {statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-emerald-700 hover:text-emerald-950 font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="mx-6 mt-4 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs">
            ⚠ {error}
          </div>
        )}

        {/* Table Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-8 h-8 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-medium text-slate-500">
                Po ngarkohen sfidat dhe konfigurimet Proxmox...
              </span>
            </div>
          ) : filteredChallenges.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-slate-300 rounded-2xl">
              <p className="text-slate-500 text-sm mb-2">Nuk u gjet asnjë sfidë me këtë filtër.</p>
              <button
                onClick={openAdd}
                className="text-xs font-semibold text-[#007B3D] hover:underline"
              >
                + Krijo një sfidë të re Proxmox tani
              </button>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {[
                        'Sfida',
                        'Statusi',
                        'Lloji & Nyja',
                        'Hardware',
                        'Shablloni',
                        'Kategoria',
                        'Pikët',
                        'Lidhja',
                        'Zgjidhje',
                        'Veprime',
                      ].map((h) => (
                        <th
                          key={h}
                          className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredChallenges.map((c) => {
                      const isEnabled = c.isEnabled !== false;
                      const diffLower = c.difficulty.toLowerCase();
                      return (
                      <tr
                        key={c.id}
                        className={clsx(
                          'transition-colors',
                          isEnabled ? 'hover:bg-slate-50' : 'bg-amber-50/30 hover:bg-amber-50/60'
                        )}
                      >
                        <td className="px-4 py-3">
                          <div className={clsx('font-bold', isEnabled ? 'text-slate-900' : 'text-slate-600')}>
                            {c.name}
                          </div>
                          <div className="font-mono text-slate-500 text-[11px]">{c.slug}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-[#007B3D] border border-emerald-200">
                              {formatVerificationTypeLabel(c.verificationType, c.autoCheckType, c.dynamicFlag)}
                            </span>
                            {c.targetTeam && TEAM_META[c.targetTeam] && (
                              <span
                                className={clsx(
                                  'inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded border',
                                  TEAM_META[c.targetTeam].badge
                                )}
                              >
                                {TEAM_META[c.targetTeam].label}
                              </span>
                            )}
                            {(!c.verificationType || c.verificationType === 'FLAG') &&
                              !c.dynamicFlag &&
                              !c.flag && (
                                <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  ⚠ Pa Flag
                                </span>
                              )}
                          </div>
                          {getSafeChallengeLinks(c.links).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {getSafeChallengeLinks(c.links).map((lnk, idx) => (
                                <a
                                  key={`${c.id}-adm-lnk-${idx}`}
                                  href={lnk.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={lnk.url}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-[#005073] border border-sky-200 hover:bg-[#005073] hover:text-white transition-colors"
                                >
                                  <span className="truncate max-w-[110px]">{lnk.label}</span>
                                  <span>↗</span>
                                </a>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={clsx(
                              'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap',
                              isEnabled
                                ? 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            )}
                          >
                            <span>{isEnabled ? '● Enable' : '⏸ Disable'}</span>
                          </span>
                          {!isEnabled && (
                            <span className="block text-[10px] text-amber-700 mt-0.5">
                              Në pritje për studentët
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={clsx(
                                'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border',
                                c.runtimeType === 'PROXMOX_VM'
                                  ? 'border-purple-200 text-purple-800 bg-purple-50'
                                  : c.runtimeType === 'DOCKER'
                                  ? 'border-sky-200 text-[#005073] bg-sky-50'
                                  : 'border-emerald-200 text-[#007B3D] bg-emerald-50'
                              )}
                            >
                              {c.runtimeType === 'PROXMOX_VM'
                                ? 'QEMU VM'
                                : c.runtimeType === 'DOCKER'
                                ? 'Docker'
                                : 'LXC (CT)'}
                            </span>
                            <span className="font-mono text-slate-600 text-[11px] font-semibold">
                              @{c.proxmoxNode || 'AUTO'}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="text-slate-800 font-semibold">
                            {c.cpuCores || 1} vCPU · {c.ramMB || 1024} MB
                          </div>
                          <div className="text-slate-500 text-[11px]">
                            Disk: {c.diskGB || 8} GB ({c.storagePool || 'local-lvm'})
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono text-slate-700">
                          {c.runtimeType === 'DOCKER' ? (
                            <span
                              className="text-slate-500 text-[11px] truncate max-w-[140px] block"
                              title={c.dockerImage}
                            >
                              {c.dockerImage}
                            </span>
                          ) : (
                            <span className="font-semibold text-[#005073]">
                              ID: {c.templateId || 101}
                              {c.templateNode && (
                                <span className="text-slate-500 font-normal text-[10px] ml-1">
                                  ({c.templateNode})
                                </span>
                              )}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="text-slate-800 font-medium">{c.category}</div>
                          <span
                            className={clsx(
                              'text-[10px] font-bold uppercase inline-block mt-0.5',
                              diffLower === 'easy'
                                ? 'text-[#007B3D]'
                                : diffLower === 'medium'
                                ? 'text-amber-600'
                                : diffLower === 'hard'
                                ? 'text-rose-600'
                                : diffLower === 'expert'
                                ? 'text-purple-700'
                                : diffLower === 'legendary'
                                ? 'px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300'
                                : 'text-slate-600'
                            )}
                          >
                            {c.difficulty}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <span className="font-bold text-[#007B3D] text-sm">{c.points}</span>
                          <span className="text-slate-500 text-[10px] ml-1">pts</span>
                        </td>

                        <td className="px-4 py-3 font-mono">
                          <span className="px-2 py-0.5 rounded border border-slate-200 text-[10px] uppercase bg-slate-50 mr-1 text-slate-700 font-semibold">
                            {c.connectionType || 'HTTP'}
                          </span>
                          <span className="text-slate-500">:{c.internalPort}</span>
                        </td>

                        <td className="px-4 py-3 text-slate-700 font-bold">
                          {c.solvedCount ?? 0}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleToggleEnabled(c)}
                              disabled={togglingId === c.id}
                              className={clsx(
                                'px-2.5 py-1 rounded-lg border font-semibold transition-colors whitespace-nowrap',
                                togglingId === c.id
                                  ? 'border-slate-200 text-slate-400 bg-slate-50 cursor-wait'
                                  : isEnabled
                                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white'
                                  : 'border-emerald-200 bg-emerald-50 text-[#007B3D] hover:bg-[#007B3D] hover:text-white'
                              )}
                            >
                              {togglingId === c.id ? '...' : isEnabled ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              onClick={() => openEdit(c)}
                              className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white font-semibold transition-colors"
                            >
                              Edito
                            </button>
                            {onOpenSiaKnowledge && (
                              <button
                                type="button"
                                title="Shto ose shiko njohuritë e Sia AI për këtë sfidë"
                                onClick={() => onOpenSiaKnowledge(c.slug)}
                                className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-[#007B3D] hover:bg-[#007B3D] hover:text-white font-semibold transition-colors whitespace-nowrap"
                              >
                                🤖 Sia
                              </button>
                            )}
                            <button
                              onClick={() => setDeletingChallenge(c)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold transition-colors"
                            >
                              Fshij
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Shfaqur: {filteredChallenges.length} nga {challenges.length} sfida gjithsej (Aktive:{' '}
            <strong className="text-[#007B3D]">{enabledCount}</strong> · Në pritje:{' '}
            <strong className="text-amber-700">{disabledCount}</strong>)
          </span>
          <span>Orkestrimi: ChallengeHoste (192.168.200.15) ➜ Proxmox Datacenter (CHF1)</span>
        </div>
      </div>

      {/* ADD MODAL */}
      {isAddOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[94vh]">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              Shto Sfidë të Re &amp; Specifiko Hardware në Proxmox
            </h3>
            {formError && (
              <div className="mb-4 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs">
                ⚠ {formError}
              </div>
            )}
            <form onSubmit={handleCreate}>
              <ChallengeFormFields
                formData={formData}
                setFormData={setFormData}
                liveNodes={liveNodes}
                liveTemplates={liveTemplates}
                liveStorages={liveStorages}
                onRefreshProxmox={fetchChallenges}
              />
              <div className="flex items-center justify-end gap-3 pt-4 mt-5 border-t border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Anulo
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
                >
                  {actionLoading ? 'Duke regjistruar...' : 'Krijo Sfidën'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingChallenge && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[94vh]">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              Modifiko Sfidën: {editingChallenge.name}
            </h3>
            {formError && (
              <div className="mb-4 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs">
                ⚠ {formError}
              </div>
            )}
            <form onSubmit={handleUpdate}>
              <ChallengeFormFields
                formData={formData}
                setFormData={setFormData}
                liveNodes={liveNodes}
                liveTemplates={liveTemplates}
                liveStorages={liveStorages}
                onRefreshProxmox={fetchChallenges}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-5 border-t border-slate-200 text-xs">
                <div>
                  {onOpenSiaKnowledge && (
                    <button
                      type="button"
                      onClick={() => onOpenSiaKnowledge(editingChallenge.slug)}
                      className="px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-[#007B3D] hover:bg-[#007B3D] hover:text-white font-bold transition-colors"
                    >
                      🤖 Menaxho Njohuritë e Sia-s
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingChallenge(null)}
                    className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
                  >
                    Anulo
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2.5 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
                  >
                    {actionLoading ? 'Duke ruajtur...' : 'Ruaj Ndryshimet'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTORE CSV MODAL */}
      {isRestoreOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[94vh] space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Restore Sfidat nga BackUp (CSV)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ngarko një skedar `.csv` të eksportuar më parë ose zgjidh një snapshot automatik nga serveri.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRestoreOpen(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2.5 py-1 rounded-lg border border-slate-200"
              >
                ✕
              </button>
            </div>

            {/* Source Tabs */}
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl w-fit text-xs font-semibold">
              <button
                type="button"
                onClick={() => handleChangeRestoreSource('file')}
                className={clsx(
                  'px-3.5 py-1.5 rounded-lg transition-colors',
                  restoreSourceType === 'file'
                    ? 'bg-white text-[#0B253A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Ngarko Skedar .CSV
              </button>
              <button
                type="button"
                onClick={() => handleChangeRestoreSource('snapshot')}
                className={clsx(
                  'px-3.5 py-1.5 rounded-lg transition-colors',
                  restoreSourceType === 'snapshot'
                    ? 'bg-white text-[#0B253A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Snapshot-et e Serverit ({snapshots.length})
              </button>
            </div>

            {/* File Input OR Server Snapshots */}
            {restoreSourceType === 'file' ? (
              <div className="border-2 border-dashed border-slate-300 rounded-2xl p-5 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs space-y-1">
                  <div className="font-bold text-slate-800">
                    {restoreFileName ? `Skedari i zgjedhur: ${restoreFileName}` : 'Zgjidh skedarin CSV të backup-it'}
                  </div>
                  <p className="text-slate-500">
                    Kolonat standarde: slug, name, description, category, difficulty, points, isEnabled, runtimeType, proxmoxNode, templateId, cpuCores, ramMB, diskGB, storagePool, connectionType, internalPort...
                  </p>
                </div>
                <label className="cursor-pointer shrink-0 bg-[#0B253A] hover:bg-[#133856] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-colors">
                  Zgjidh .CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleRestoreFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            ) : snapshots.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
                Nuk ka ende snapshot-e CSV të ruajtura në server. Kliko <strong>BackUp (CSV)</strong> për të krijuar kopjen e parë.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {snapshots.map((snap) => (
                  <div
                    key={snap.filename}
                    onClick={() => handleChangeRestoreSource('snapshot', snap.filename)}
                    className={clsx(
                      'px-4 py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors',
                      selectedSnapshot === snap.filename
                        ? 'bg-sky-50 text-[#0B253A]'
                        : 'hover:bg-slate-50 text-slate-700'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="radio"
                        checked={selectedSnapshot === snap.filename}
                        onChange={() => handleChangeRestoreSource('snapshot', snap.filename)}
                      />
                      <div className="truncate">
                        <div className="font-mono font-bold truncate">{snap.filename}</div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(snap.createdAt).toLocaleString()} · {snap.challengeCount} sfida · {(snap.sizeBytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadChallengesBackupCsv(snap.filename).catch(() => null);
                      }}
                      className="text-[11px] font-semibold text-[#005073] hover:underline shrink-0"
                    >
                      ⬇ Shkarko
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Restore Mode */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Mënyra e Restore-it</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {(
                  [
                    {
                      value: 'upsert',
                      title: 'Shto & Përditëso (Upsert)',
                      desc: 'Rikrijon sfidat që mungojnë dhe përditëson ekzistueset.',
                    },
                    {
                      value: 'skip_existing',
                      title: 'Vetëm që Mungojnë',
                      desc: 'Rivendos vetëm sfidat e fshira, nuk prek ekzistueset.',
                    },
                    {
                      value: 'replace_all',
                      title: 'Zëvendëso të Gjitha',
                      desc: 'Fshin sfidat jashtë CSV-së (përfshirë instancat e tyre).',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleChangeRestoreMode(opt.value)}
                    className={clsx(
                      'text-left border rounded-xl p-3 transition-all',
                      restoreMode === opt.value
                        ? opt.value === 'replace_all'
                          ? 'border-rose-400 bg-rose-50 text-rose-900 ring-2 ring-rose-200'
                          : 'border-[#007B3D] bg-emerald-50 text-emerald-950 ring-2 ring-[#007B3D]/15'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    )}
                  >
                    <div className="font-bold">{opt.title}</div>
                    <div className="text-[11px] opacity-80 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Validation Errors */}
            {restoreErrors.length > 0 && (
              <div className="border border-rose-200 bg-rose-50 rounded-xl p-3.5 text-xs text-rose-800 space-y-1">
                <div className="font-bold">⚠ Gabime në skedarin CSV:</div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {restoreErrors.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Dry-Run Preview */}
            {restorePreview && (
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800">
                    Parashikimi i Restore-it ({restorePreview.totalRows} sfida në CSV)
                  </span>
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      +{restorePreview.createdCount} Krijohen
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      ↻ {restorePreview.updatedCount} Përditësohen
                    </span>
                    {restorePreview.skippedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        {restorePreview.skippedCount} Anashkalohen
                      </span>
                    )}
                    {restorePreview.deletedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        −{restorePreview.deletedCount} Fshihen
                      </span>
                    )}
                  </div>
                </div>

                {restorePreview.preview && restorePreview.preview.length > 0 && (
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {restorePreview.preview.map((item) => (
                      <div
                        key={item.slug}
                        className="px-4 py-2 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800">{item.name}</span>{' '}
                          <span className="font-mono text-[11px] text-slate-500">({item.slug})</span>
                          <div className="text-[11px] text-slate-500">
                            {item.runtimeType} · @{item.proxmoxNode} · {item.difficulty} · {item.points} pts ·{' '}
                            {item.isEnabled ? 'Enable' : 'Disable'}
                            {item.verificationType ? ` · ${item.verificationType}` : ''}
                            {item.linksCount ? ` · ${item.linksCount} link-e` : ''}
                          </div>
                        </div>
                        <span
                          className={clsx(
                            'text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0',
                            item.action === 'CREATE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : item.action === 'UPDATE'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          )}
                        >
                          {item.action}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs">
              <span className="text-slate-500">
                Për siguri, një kopje automatike ruhet në server para çdo restore-i.
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsRestoreOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Anulo
                </button>
                <button
                  type="button"
                  disabled={restoreLoading || !restorePreview || restoreErrors.length > 0}
                  onClick={handleExecuteRestore}
                  className={clsx(
                    'px-5 py-2.5 text-white font-bold rounded-xl disabled:opacity-50 transition-colors',
                    restoreMode === 'replace_all'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-[#007B3D] hover:bg-[#006632]'
                  )}
                >
                  {restoreLoading ? 'Duke kryer Restore...' : 'Konfirmo Restore'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      {deletingChallenge && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-rose-700 mb-2">
              ⚠ Konfirmo Fshirjen e Sfidës
            </h3>
            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              A jeni i sigurt që dëshironi të fshini sfidën{' '}
              <span className="text-slate-900 font-bold">&quot;{deletingChallenge.name}&quot;</span>?
              <br />
              <br />
              <span className="text-rose-700 font-semibold">Kujdes:</span> ChallengeHoste do të
              heqë nga HA dhe fshijë çdo instancë aktive të kësaj sfide nga Proxmox VE dhe disku.
            </p>

            <div className="flex items-center justify-end gap-3 text-xs">
              <button
                type="button"
                onClick={() => setDeletingChallenge(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl disabled:opacity-50"
              >
                {actionLoading ? 'Duke fshirë...' : 'Fshij Sfidën'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
