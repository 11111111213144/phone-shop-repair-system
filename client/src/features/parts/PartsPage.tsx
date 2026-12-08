import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Cpu,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import {
  createPartApi,
  listPartsApi,
  updatePartApi,
} from '../../api/parts.api';
import { issuePartUsageApi, listRepairJobsApi } from '../../api/repairs.api';
import { formatCurrency } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/useToast';
import { REPAIR_STATUS, type Part, type RepairJob } from '../../types';

export function PartsPage() {
  const { addToast } = useToast();

  const [parts, setParts] = useState<Part[]>([]);
  const [activeJobs, setActiveJobs] = useState<RepairJob[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Create / Edit Part Modal
  const [isPartModalOpen, setIsPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<Part | null>(null);
  const [partNo, setPartNo] = useState('');
  const [partName, setPartName] = useState('');
  const [partStockQty, setPartStockQty] = useState('0');
  const [partMinQty, setPartMinQty] = useState('3');
  const [partUnitPrice, setPartUnitPrice] = useState('');
  const [partModalError, setPartModalError] = useState<string | null>(null);
  const [isSavingPart, setIsSavingPart] = useState(false);

  // Adjust Stock Modal
  const [adjustPart, setAdjustPart] = useState<Part | null>(null);
  const [adjustQty, setAdjustQty] = useState('5');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);

  // Issue to Repair Job Modal
  const [issuePart, setIssuePart] = useState<Part | null>(null);
  const [issueJobId, setIssueJobId] = useState<number | ''>('');
  const [issueQty, setIssueQty] = useState('1');
  const [issueError, setIssueError] = useState<string | null>(null);
  const [isIssuing, setIsIssuing] = useState(false);

  const refreshData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [partsRes, jobsRes] = await Promise.all([
        listPartsApi(),
        listRepairJobsApi(),
      ]);
      setParts(partsRes.data ?? []);
      setActiveJobs(
        (jobsRes.data ?? []).filter(
          (j) =>
            j.status === REPAIR_STATUS.APPROVED ||
            j.status === REPAIR_STATUS.REPAIRING,
        ),
      );
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลคลังอะไหล่ได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listPartsApi(), listRepairJobsApi()])
      .then(([partsRes, jobsRes]) => {
        if (cancelled) return;
        setParts(partsRes.data ?? []);
        setActiveJobs(
          (jobsRes.data ?? []).filter(
            (j) =>
              j.status === REPAIR_STATUS.APPROVED ||
              j.status === REPAIR_STATUS.REPAIRING,
          ),
        );
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดข้อมูลคลังอะไหล่ได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const lowStockCount = parts.filter(
      (p) => p.isLowStock ?? p.stockQty <= p.minQty,
    ).length;
    const totalValue = parts.reduce(
      (sum, p) => sum + Number(p.unitPrice) * p.stockQty,
      0,
    );
    return { totalItems: parts.length, lowStockCount, totalValue };
  }, [parts]);

  const filteredParts = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return parts.filter((part) => {
      const isLow = part.isLowStock ?? part.stockQty <= part.minQty;
      if (lowStockOnly && !isLow) return false;
      if (!keyword) return true;
      return `${part.partNo} ${part.name}`.toLowerCase().includes(keyword);
    });
  }, [parts, lowStockOnly, search]);

  function openCreatePartModal() {
    setEditingPart(null);
    setPartNo('');
    setPartName('');
    setPartStockQty('0');
    setPartMinQty('3');
    setPartUnitPrice('');
    setPartModalError(null);
    setIsPartModalOpen(true);
  }

  function openEditPartModal(part: Part) {
    setEditingPart(part);
    setPartNo(part.partNo);
    setPartName(part.name);
    setPartStockQty(String(part.stockQty));
    setPartMinQty(String(part.minQty));
    setPartUnitPrice(String(Number(part.unitPrice)));
    setPartModalError(null);
    setIsPartModalOpen(true);
  }

  async function handleSavePart(event: FormEvent) {
    event.preventDefault();
    setPartModalError(null);

    const minQty = Number(partMinQty);
    const unitPrice = Number(partUnitPrice);
    const stockQty = Number(partStockQty);

    if (!Number.isInteger(minQty) || minQty < 0) {
      setPartModalError('จำนวนขั้นต่ำต้องเป็นจำนวนเต็มที่ไม่ติดลบ');
      return;
    }
    if (Number.isNaN(unitPrice) || unitPrice <= 0) {
      setPartModalError('ราคาต่อหน่วยต้องมากกว่า 0');
      return;
    }

    setIsSavingPart(true);
    try {
      if (editingPart) {
        await updatePartApi(editingPart.id, {
          name: partName.trim(),
          minQty,
          unitPrice,
        });
        addToast('แก้ไขอัปเดตอะไหล่แล้ว', partName.trim(), 'success');
      } else {
        if (!Number.isInteger(stockQty) || stockQty < 0) {
          setPartModalError('จำนวนสต็อกเริ่มต้นต้องเป็นจำนวนเต็มที่ไม่ติดลบ');
          setIsSavingPart(false);
          return;
        }
        await createPartApi({
          partNo: partNo.trim(),
          name: partName.trim(),
          stockQty,
          minQty,
          unitPrice,
        });
        addToast('เพิ่มอะไหล่ใหม่แล้ว', partName.trim(), 'success');
      }
      setIsPartModalOpen(false);
      await refreshData();
    } catch (err) {
      setPartModalError(
        err instanceof Error ? err.message : 'บันทึกข้อมูลอะไหล่ไม่สำเร็จ',
      );
    } finally {
      setIsSavingPart(false);
    }
  }

  function openAdjustModal(part: Part) {
    setAdjustPart(part);
    setAdjustQty('5');
    setAdjustError(null);
  }

  async function handleAdjustStock(event: FormEvent) {
    event.preventDefault();
    if (!adjustPart) return;
    setAdjustError(null);

    const delta = Number(adjustQty);
    if (!Number.isInteger(delta) || delta === 0) {
      setAdjustError('กรุณาระบุจำนวนเต็มที่ไม่ใช่ 0 (เช่น +5 หรือ -2)');
      return;
    }

    setIsAdjusting(true);
    try {
      await updatePartApi(adjustPart.id, { adjustQty: delta });
      addToast(
        'ปรับสต็อกอะไหล่แล้ว',
        `${adjustPart.name} (${delta > 0 ? `+${delta}` : delta} ชิ้น)`,
        'success',
      );
      setAdjustPart(null);
      await refreshData();
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : 'ปรับสต็อกไม่สำเร็จ',
      );
    } finally {
      setIsAdjusting(false);
    }
  }

  function openIssueModal(part: Part) {
    setIssuePart(part);
    setIssueJobId(activeJobs[0]?.id ?? '');
    setIssueQty('1');
    setIssueError(null);
  }

  async function handleIssueToJob(event: FormEvent) {
    event.preventDefault();
    if (!issuePart) return;
    setIssueError(null);

    if (!issueJobId) {
      setIssueError('กรุณาเลือกใบงานซ่อม');
      return;
    }

    const qty = Number(issueQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setIssueError('จำนวนที่เบิกต้องมากกว่า 0');
      return;
    }

    setIsIssuing(true);
    try {
      await issuePartUsageApi(issueJobId, { partId: issuePart.id, qty });
      addToast(
        'เบิกอะไหล่เข้างานซ่อมแล้ว',
        `${issuePart.name} x${qty} ชิ้น`,
        'success',
      );
      setIssuePart(null);
      await refreshData();
    } catch (err) {
      setIssueError(
        err instanceof Error ? err.message : 'เบิกอะไหล่ไม่สำเร็จ',
      );
    } finally {
      setIsIssuing(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            คลังอะไหล่และการเบิกใช้งาน
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ติดตามสต็อกอะไหล่ แจ้งเตือนจุดสั่งซื้อขั้นต่ำ
            และเบิกอะไหล่เข้างานซ่อมแบบตัดสต็อกอัตโนมัติ
          </p>
        </div>
        <button
          type="button"
          onClick={openCreatePartModal}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" /> เพิ่มอะไหล่ใหม่
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            รายการอะไหล่ทั้งหมด
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {stats.totalItems} รายการ
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLowStockOnly((prev) => !prev)}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            lowStockOnly
              ? 'border-red-500 bg-red-50 ring-2 ring-red-100'
              : stats.lowStockCount > 0
                ? 'border-red-200 bg-white'
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
            <span>ใกล้หมดสต็อก (คลิกเพื่อกรอง)</span>
            {stats.lowStockCount > 0 && (
              <AlertTriangle className="w-4 h-4 text-red-500" />
            )}
          </div>
          <div
            className={`text-2xl font-bold mt-1 tabular-nums ${
              stats.lowStockCount > 0 ? 'text-red-600' : 'text-emerald-600'
            }`}
          >
            {stats.lowStockCount} รายการ
          </div>
        </button>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            มูลค่าสต็อกรวม
          </div>
          <div className="text-2xl font-bold text-blue-600 mt-1 tabular-nums">
            {formatCurrency(stats.totalValue)}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {loadError}
        </div>
      )}

      {/* Search & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัส SKU อะไหล่ หรือชื่ออะไหล่..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-blue-500"
            />
          </div>
          {lowStockOnly && (
            <button
              type="button"
              onClick={() => setLowStockOnly(false)}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              แสดงทั้งหมด
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            กำลังโหลดรายการอะไหล่...
          </div>
        ) : filteredParts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            ไม่พบรายการอะไหล่
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[740px]">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-3.5 font-semibold">รหัสอะไหล่</th>
                  <th className="p-3.5 font-semibold">ชื่ออะไหล่</th>
                  <th className="p-3.5 font-semibold text-center">
                    คงเหลือ / ขั้นต่ำ
                  </th>
                  <th className="p-3.5 font-semibold text-right">
                    ราคาต่อหน่วย
                  </th>
                  <th className="p-3.5 font-semibold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredParts.map((p) => {
                  const isLow = p.isLowStock ?? p.stockQty <= p.minQty;
                  return (
                    <tr
                      key={p.id}
                      className={isLow ? 'bg-red-50/50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="p-3.5 font-bold tabular-nums text-slate-700">
                        {p.partNo}
                      </td>
                      <td className="p-3.5 font-bold text-slate-900">
                        {p.name}
                      </td>
                      <td className="p-3.5 text-center">
                        <span
                          className={`px-2.5 py-1 rounded-full font-bold tabular-nums ${
                            isLow
                              ? 'bg-red-100 text-red-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {p.stockQty} / {p.minQty}
                        </span>
                      </td>
                      <td className="p-3.5 text-right font-bold text-slate-900 tabular-nums">
                        {formatCurrency(p.unitPrice)}
                      </td>
                      <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openAdjustModal(p)}
                          className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-bold cursor-pointer"
                        >
                          + รับเข้า / ปรับสต็อก
                        </button>
                        <button
                          type="button"
                          disabled={p.stockQty <= 0 || activeJobs.length === 0}
                          onClick={() => openIssueModal(p)}
                          className="px-2.5 py-1.5 bg-violet-50 hover:bg-violet-100 disabled:opacity-40 text-violet-700 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Cpu className="w-3 h-3" /> เบิกเข้างาน
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPartModal(p)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> แก้ไข
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Part Modal */}
      <Modal
        open={isPartModalOpen}
        title={editingPart ? 'แก้ไขข้อมูลอะไหล่' : 'เพิ่มอะไหล่ใหม่'}
        onClose={() => setIsPartModalOpen(false)}
      >
        <form onSubmit={handleSavePart} className="space-y-4">
          {partModalError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {partModalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              รหัสอะไหล่ (Part No.)
            </label>
            <input
              required
              disabled={Boolean(editingPart)}
              type="text"
              value={partNo}
              onChange={(e) => setPartNo(e.target.value)}
              placeholder="เช่น SCR-IP15P"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ชื่ออะไหล่
            </label>
            <input
              required
              type="text"
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              placeholder="เช่น หน้าจอ OLED iPhone 15 Pro"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            {!editingPart && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สต็อกตั้งต้น
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  value={partStockQty}
                  onChange={(e) => setPartStockQty(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                จุดเตือนขั้นต่ำ
              </label>
              <input
                required
                type="number"
                min="0"
                value={partMinQty}
                onChange={(e) => setPartMinQty(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ราคาต่อหน่วย (฿)
              </label>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={partUnitPrice}
                onChange={(e) => setPartUnitPrice(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsPartModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingPart}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isSavingPart ? 'กำลังบันทึก...' : 'บันทึกอะไหล่'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustPart)}
        title={`ปรับสต็อก — ${adjustPart?.name ?? ''}`}
        onClose={() => setAdjustPart(null)}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleAdjustStock} className="space-y-4">
          {adjustError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {adjustError}
            </div>
          )}
          <div className="text-xs text-slate-500">
            สต็อกปัจจุบัน:{' '}
            <span className="font-bold text-slate-900 tabular-nums">
              {adjustPart?.stockQty ?? 0} ชิ้น
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              จำนวนที่เพิ่ม/ลด (เช่น 5 หรือ -2)
            </label>
            <input
              required
              type="number"
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdjustPart(null)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isAdjusting}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isAdjusting ? 'กำลังปรับ...' : 'ยืนยันปรับสต็อก'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Part to Job Modal */}
      <Modal
        open={Boolean(issuePart)}
        title={`เบิกอะไหล่เข้างานซ่อม — ${issuePart?.name ?? ''}`}
        onClose={() => setIssuePart(null)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleIssueToJob} className="space-y-4">
          {issueError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {issueError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เลือกใบงานซ่อมที่กำลังดำเนินการ
            </label>
            <select
              value={issueJobId}
              onChange={(e) =>
                setIssueJobId(e.target.value ? Number(e.target.value) : '')
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            >
              <option value="">-- เลือกใบงาน --</option>
              {activeJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.jobNo} ·{' '}
                  {j.device.product
                    ? `${j.device.product.brand} ${j.device.product.model}`
                    : j.device.modelName || '-'}{' '}
                  ({j.customer.name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              จำนวนที่เบิก (คงเหลือ {issuePart?.stockQty ?? 0})
            </label>
            <input
              required
              type="number"
              min="1"
              max={issuePart?.stockQty ?? 1}
              value={issueQty}
              onChange={(e) => setIssueQty(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIssuePart(null)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isIssuing}
              className="px-4 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isIssuing ? 'กำลังเบิก...' : 'ยืนยันเบิกอะไหล่'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
