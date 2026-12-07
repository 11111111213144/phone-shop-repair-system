import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createPartApi,
  listPartsApi,
  updatePartApi,
} from '../../api/parts.api';
import { issuePartUsageApi, listRepairJobsApi } from '../../api/repairs.api';
import { formatCurrency } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { REPAIR_STATUS, type Part, type RepairJob } from '../../types';

export function PartsPage() {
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
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);

  // Issue to Repair Job Modal
  const [issuePart, setIssuePart] = useState<Part | null>(null);
  const [issueJobId, setIssueJobId] = useState<number | ''>('');
  const [issueQty, setIssueQty] = useState('1');
  const [issueError, setIssueError] = useState<string | null>(null);
  const [isIssuing, setIsIssuing] = useState(false);

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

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
        if (!cancelled) {
          setIsLoading(false);
        }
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
    return {
      totalItems: parts.length,
      lowStockCount,
      totalValue,
    };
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
        setBannerMessage(`แก้ไขข้อมูลอะไหล่ "${partName.trim()}" เรียบร้อยแล้ว`);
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
        setBannerMessage(`เพิ่มอะไหล่ "${partName.trim()}" เรียบร้อยแล้ว`);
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
      setBannerMessage(
        `ปรับสต็อก "${adjustPart.name}" (${delta > 0 ? `+${delta}` : delta}) เรียบร้อยแล้ว`,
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
      await issuePartUsageApi(issueJobId, {
        partId: issuePart.id,
        qty,
      });
      setBannerMessage(
        `เบิกอะไหล่ "${issuePart.name}" จำนวน ${qty} ชิ้นเข้างานซ่อมเรียบร้อยแล้ว`,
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">คลังอะไหล่และการเบิก</h1>
          <p className="text-sm text-slate-600 mt-1">
            จัดการสต็อกอะไหล่ แจ้งเตือนอะไหล่ใกล้หมด และเบิกอะไหล่เข้างานซ่อมแบบตัดสต็อกอัตโนมัติ
          </p>
        </div>

        <button
          type="button"
          onClick={openCreatePartModal}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors self-start sm:self-auto cursor-pointer"
        >
          + เพิ่มอะไหล่ใหม่
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">รายการอะไหล่ทั้งหมด</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {stats.totalItems}
          </p>
        </div>
        <div
          className={`rounded-xl border p-4 ${
            stats.lowStockCount > 0
              ? 'bg-rose-50 border-rose-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <p
            className={`text-xs font-medium ${
              stats.lowStockCount > 0 ? 'text-rose-700' : 'text-slate-500'
            }`}
          >
            อะไหล่ใกล้หมด (≤ ขั้นต่ำ)
          </p>
          <p
            className={`text-2xl font-bold mt-1 ${
              stats.lowStockCount > 0 ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {stats.lowStockCount}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">มูลค่าอะไหล่คงคลัง</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {formatCurrency(stats.totalValue)}
          </p>
        </div>
      </div>

      {bannerMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-2">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {/* Table Section */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            แสดงเฉพาะอะไหล่ใกล้หมด
          </label>

          <div className="flex gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัสหรือชื่ออะไหล่..."
              className="w-full sm:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
            <button
              type="button"
              onClick={() => void refreshData()}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              รีเฟรช
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            กำลังโหลดข้อมูลอะไหล่...
          </div>
        ) : filteredParts.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
            ไม่พบรายการอะไหล่ที่ตรงกับเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left text-sm border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-2.5 pr-3">รหัสอะไหล่</th>
                  <th className="py-2.5 pr-3">ชื่ออะไหล่</th>
                  <th className="py-2.5 pr-3 text-center">คงเหลือ</th>
                  <th className="py-2.5 pr-3 text-center">ขั้นต่ำ</th>
                  <th className="py-2.5 pr-3 text-right">ราคา/หน่วย</th>
                  <th className="py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredParts.map((part) => {
                  const isLow = part.isLowStock ?? part.stockQty <= part.minQty;
                  return (
                    <tr key={part.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                        {part.partNo}
                      </td>
                      <td className="py-3 pr-3 font-medium text-slate-900">
                        {part.name}
                      </td>
                      <td className="py-3 pr-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isLow
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {part.stockQty}
                          {isLow && <span>(ใกล้หมด)</span>}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-center text-slate-600">
                        {part.minQty}
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold text-slate-900">
                        {formatCurrency(part.unitPrice)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={part.stockQty <= 0}
                            onClick={() => openIssueModal(part)}
                            className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
                          >
                            เบิกเข้างานซ่อม
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(part)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            ปรับสต็อก
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPartModal(part)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            แก้ไข
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create / Edit Part Modal */}
      <Modal
        open={isPartModalOpen}
        title={editingPart ? 'แก้ไขข้อมูลอะไหล่' : 'เพิ่มอะไหล่ใหม่'}
        onClose={() => setIsPartModalOpen(false)}
      >
        {partModalError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {partModalError}
          </div>
        )}
        <form onSubmit={handleSavePart} className="space-y-4">
          <div>
            <label
              htmlFor="part-no"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              รหัสอะไหล่ *
            </label>
            <input
              id="part-no"
              type="text"
              required
              disabled={Boolean(editingPart)}
              value={partNo}
              onChange={(e) => setPartNo(e.target.value)}
              placeholder="BAT-IP15"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="part-name"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              ชื่ออะไหล่ *
            </label>
            <input
              id="part-name"
              type="text"
              required
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              placeholder="แบตเตอรี่ iPhone 15"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!editingPart && (
              <div>
                <label
                  htmlFor="part-stock"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  สต็อกเริ่มต้น *
                </label>
                <input
                  id="part-stock"
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={partStockQty}
                  onChange={(e) => setPartStockQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label
                htmlFor="part-min"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                จุดแจ้งเตือน (ขั้นต่ำ) *
              </label>
              <input
                id="part-min"
                type="number"
                required
                min="0"
                step="1"
                value={partMinQty}
                onChange={(e) => setPartMinQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="part-price"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                ราคาต่อหน่วย (บาท) *
              </label>
              <input
                id="part-price"
                type="number"
                required
                min="0.01"
                step="0.01"
                value={partUnitPrice}
                onChange={(e) => setPartUnitPrice(e.target.value)}
                placeholder="1200"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsPartModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingPart}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isSavingPart ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustPart)}
        title="เติม / ปรับจำนวนสต็อกอะไหล่"
        onClose={() => setAdjustPart(null)}
      >
        {adjustPart && (
          <form onSubmit={handleAdjustStock} className="space-y-4">
            {adjustError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {adjustError}
              </div>
            )}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm">
              <div className="font-semibold text-slate-900">
                [{adjustPart.partNo}] {adjustPart.name}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                คงเหลือปัจจุบัน: <span className="font-bold">{adjustPart.stockQty}</span> ชิ้น
              </div>
            </div>
            <div>
              <label
                htmlFor="adjust-qty"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                จำนวนที่ต้องการเพิ่ม (+) หรือลด (-) *
              </label>
              <input
                id="adjust-qty"
                type="number"
                required
                step="1"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
              <p className="text-xs text-slate-500 mt-1">
                ใส่เลขบวกเพื่อเติมสต็อก (เช่น 10) หรือใส่เลขลบเพื่อลดสต็อก (เช่น -2)
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustPart(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isAdjusting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {isAdjusting ? 'กำลังปรับสต็อก...' : 'ยืนยันปรับสต็อก'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Issue Part to Repair Job Modal */}
      <Modal
        open={Boolean(issuePart)}
        title="เบิกอะไหล่เข้างานซ่อม"
        onClose={() => setIssuePart(null)}
      >
        {issuePart && (
          <form onSubmit={handleIssueToJob} className="space-y-4">
            {issueError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {issueError}
              </div>
            )}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm space-y-1">
              <div className="font-semibold text-slate-900">
                [{issuePart.partNo}] {issuePart.name}
              </div>
              <div className="text-xs text-slate-600">
                คงเหลือ: <span className="font-bold">{issuePart.stockQty}</span> ชิ้น · ราคา/หน่วย:{' '}
                {formatCurrency(issuePart.unitPrice)}
              </div>
            </div>

            <div>
              <label
                htmlFor="issue-modal-job"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                เลือกใบงานซ่อม (สถานะอนุมัติซ่อม / กำลังซ่อม) *
              </label>
              <select
                id="issue-modal-job"
                required
                value={issueJobId}
                onChange={(e) =>
                  setIssueJobId(e.target.value ? Number(e.target.value) : '')
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              >
                <option value="">
                  {activeJobs.length === 0
                    ? 'ไม่มีงานซ่อมที่พร้อมเบิกอะไหล่'
                    : '-- เลือกใบงานซ่อม --'}
                </option>
                {activeJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.jobNo} —{' '}
                    {job.device.product
                      ? `${job.device.product.brand} ${job.device.product.model}`
                      : job.device.modelName || '-'}{' '}
                    ({job.customer.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="issue-modal-qty"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                จำนวนที่เบิก *
              </label>
              <input
                id="issue-modal-qty"
                type="number"
                required
                min="1"
                max={issuePart.stockQty}
                step="1"
                value={issueQty}
                onChange={(e) => setIssueQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIssuePart(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isIssuing || activeJobs.length === 0}
                className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
              >
                {isIssuing ? 'กำลังเบิกอะไหล่...' : 'ยืนยันเบิกอะไหล่'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
