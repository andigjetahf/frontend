'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { AdminChallenge, ChallengeRuntime, ConnectionType, ProxmoxNode } from '@/types';
import {
  getAdminChallenges,
  createAdminChallenge,
  updateAdminChallenge,
  deleteAdminChallenge,
  getProxmoxNodes,
  getProxmoxTemplates,
  getProxmoxStorages,
} from '@/lib/backendApi';
import clsx from 'clsx';

interface ChallengeManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChallengeCountChanged?: () => void;
}

interface ChallengeFormData {
  name: string;
  slug: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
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
                  AUTO — Zgjidh automatikisht nyjen më të mirë (pms1 / pms2 / pms3)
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
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Docker Image *</label>
              <input
                type="text"
                required
                placeholder="p.sh. bkimminich/juice-shop:v16.0.0"
                value={formData.dockerImage}
                onChange={(e) => setFormData({ ...formData, dockerImage: e.target.value })}
                className={inputCls}
              />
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
                    value={formData.templateNode || 'pms1'}
                    onChange={(e) => setFormData({ ...formData, templateNode: e.target.value })}
                    className={inputCls}
                  >
                    <option value="pms1">Burimi në pms1</option>
                    <option value="pms2">Burimi në pms2</option>
                    <option value="pms3">Burimi në pms3</option>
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
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
            <option value="Insane">Insane</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Pikët *</label>
          <input
            type="number"
            required
            min={10}
            max={5000}
            value={formData.points}
            onChange={(e) =>
              setFormData({ ...formData, points: parseInt(e.target.value, 10) || 500 })
            }
            className={clsx(inputCls, 'font-bold text-[#007B3D]')}
          />
        </div>
      </div>
    </div>
  );
}

export default function ChallengeManagementModal({
  isOpen,
  onClose,
  onChallengeCountChanged,
}: ChallengeManagementModalProps) {
  const [challenges, setChallenges] = useState<AdminChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('ALL');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<AdminChallenge | null>(null);
  const [deletingChallenge, setDeletingChallenge] = useState<AdminChallenge | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
      const matchesDiff =
        difficultyFilter === 'ALL' ||
        c.difficulty.toLowerCase() === difficultyFilter.toLowerCase();
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.proxmoxNode && c.proxmoxNode.toLowerCase().includes(q)) ||
        c.description.toLowerCase().includes(q);
      return matchesDiff && matchesSearch;
    });
  }, [challenges, difficultyFilter, search]);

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
      difficulty: c.difficulty,
      points: c.points,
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
    });
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.description) {
      setFormError('Emri dhe përshkrimi janë të detyrueshëm.');
      return;
    }
    setActionLoading(true);
    setFormError(null);
    try {
      await createAdminChallenge(formData);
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
    setActionLoading(true);
    setFormError(null);
    try {
      await updateAdminChallenge(editingChallenge.id, formData);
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-7xl my-8 flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#007B3D] text-white uppercase tracking-wider">
              Proxmox &amp; CTF
            </span>
            <div>
              <h2 className="text-lg font-bold">Drejtoriumi i Sfidave &amp; Hardware Specs</h2>
              <p className="text-xs text-slate-300">
                Përcakto llojin (CT/VM/Docker), nyjen (AUTO / pms1..pms3), Template ID, CPU/RAM/Disk &amp; Lidhjen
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

            <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden">
              {(['ALL', 'Easy', 'Medium', 'Hard'] as const).map((d) => (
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
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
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
                    {filteredChallenges.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{c.name}</div>
                          <div className="font-mono text-slate-500 text-[11px]">{c.slug}</div>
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
                              'text-[10px] font-bold uppercase',
                              c.difficulty.toLowerCase() === 'easy'
                                ? 'text-[#007B3D]'
                                : c.difficulty.toLowerCase() === 'hard'
                                ? 'text-rose-600'
                                : 'text-amber-600'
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
                              onClick={() => openEdit(c)}
                              className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white font-semibold transition-colors"
                            >
                              Edito
                            </button>
                            <button
                              onClick={() => setDeletingChallenge(c)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold transition-colors"
                            >
                              Fshij
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Shfaqur: {filteredChallenges.length} nga {challenges.length} sfida gjithsej
          </span>
          <span>Orkestrimi: ChallengeHoste (192.168.200.15) ➜ Proxmox Datacenter (CHF1)</span>
        </div>
      </div>

      {/* ADD MODAL */}
      {isAddOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl overflow-y-auto max-h-[92vh]">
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
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl overflow-y-auto max-h-[92vh]">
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
              <div className="flex items-center justify-end gap-3 pt-4 mt-5 border-t border-slate-200 text-xs">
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
            </form>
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
