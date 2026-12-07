import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  createRepairJobApi,
  getRepairQrApi,
  getRepairReceiptPdfApi,
  listTechniciansApi,
} from '../../api/repairs.api';
import {
  createCustomerApi,
  listCustomersApi,
  listDevicesApi,
} from '../../api/sales.api';
import {
  formatDateTime,
  openPdfBlobInNewTab,
} from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { DeviceStatusBadge } from '../../components/StatusBadge';
import {
  DEVICE_STATUS,
  type Customer,
  type Device,
  type RepairJob,
  type Technician,
} from '../../types';

type DeviceMode = 'existing' | 'external';

export function RepairIntakePage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Customer form state
  const [customerFilter, setCustomerFilter] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | ''>('');

  // Device form state
  const [deviceMode, setDeviceMode] = useState<DeviceMode>('existing');
  const [deviceFilter, setDeviceFilter] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | ''>('');
  const [externalImei, setExternalImei] = useState('');
  const [externalModelName, setExternalModelName] = useState('');

  // Job fields
  const [symptom, setSymptom] = useState('');
  const [technicianId, setTechnicianId] = useState<number | ''>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Created confirmation modal
  const [createdJob, setCreatedJob] = useState<RepairJob | null>(null);
  const [createdJobQr, setCreatedJobQr] = useState<string | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Walk-in customer modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [customerModalError, setCustomerModalError] = useState<string | null>(
    null,
  );
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      listCustomersApi(),
      listDevicesApi(),
      listTechniciansApi(),
    ])
      .then(([customersRes, devicesRes, techRes]) => {
        if (cancelled) return;
        setCustomers(customersRes.data ?? []);
        setDevices(
          (devicesRes.data ?? []).filter(
            (d) => d.status !== DEVICE_STATUS.IN_STOCK,
          ),
        );
        setTechnicians(techRes.data ?? []);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดข้อมูลสำหรับเปิดใบรับซ่อมได้',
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

  const filteredCustomers = useMemo(() => {
    const keyword = customerFilter.trim().toLowerCase();
    if (!keyword) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(keyword) ||
        c.phone.toLowerCase().includes(keyword),
    );
  }, [customers, customerFilter]);

  const filteredDevices = useMemo(() => {
    const keyword = deviceFilter.trim().toLowerCase();
    if (!keyword) return devices;
    return devices.filter((d) => {
      const modelText = d.product
        ? `${d.product.brand} ${d.product.model}`
        : d.modelName ?? '';
      return (
        d.imei.toLowerCase().includes(keyword) ||
        modelText.toLowerCase().includes(keyword)
      );
    });
  }, [devices, deviceFilter]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    if (!selectedCustomerId) {
      setSubmitError('กรุณาเลือกลูกค้า');
      return;
    }

    if (deviceMode === 'existing' && !selectedDeviceId) {
      setSubmitError('กรุณาเลือกเครื่องจากระบบ');
      return;
    }

    if (deviceMode === 'external') {
      if (externalImei.trim().length < 10) {
        setSubmitError('เลข IMEI ต้องมีอย่างน้อย 10 ตัวอักษร');
        return;
      }
      if (!externalModelName.trim()) {
        setSubmitError('กรุณาระบุชื่อรุ่นเครื่อง');
        return;
      }
    }

    if (!symptom.trim()) {
      setSubmitError('กรุณาระบุอาการเสีย');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createRepairJobApi({
        customerId: selectedCustomerId,
        ...(deviceMode === 'existing' && selectedDeviceId
          ? { deviceId: selectedDeviceId }
          : {
              imei: externalImei.trim(),
              modelName: externalModelName.trim(),
            }),
        symptom: symptom.trim(),
        ...(technicianId ? { technicianId } : {}),
      });

      if (res.data) {
        const job = res.data;
        setCreatedJob(job);
        setCreatedJobQr(null);
        setCopiedToken(false);
        setSymptom('');
        setSelectedDeviceId('');
        setExternalImei('');
        setExternalModelName('');
        setTechnicianId('');
        void getRepairQrApi(job.id)
          .then((qrRes) => {
            if (qrRes.data?.qrDataUrl) {
              setCreatedJobQr(qrRes.data.qrDataUrl);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'เปิดใบรับซ่อมไม่สำเร็จ',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateCustomer(event: FormEvent) {
    event.preventDefault();
    setCustomerModalError(null);
    setIsCreatingCustomer(true);

    try {
      const res = await createCustomerApi({
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim(),
        ...(newCustomerEmail.trim()
          ? { email: newCustomerEmail.trim() }
          : {}),
      });
      if (res.data) {
        const created = res.data;
        setCustomers((prev) => [created, ...prev]);
        setSelectedCustomerId(created.id);
      }
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewCustomerEmail('');
      setIsCustomerModalOpen(false);
    } catch (err) {
      setCustomerModalError(
        err instanceof Error ? err.message : 'เพิ่มลูกค้าไม่สำเร็จ',
      );
    } finally {
      setIsCreatingCustomer(false);
    }
  }

  async function handleCopyTrackingUrl(token: string) {
    const url = `${window.location.origin}/track/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(true);
    } catch {
      setCopiedToken(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ใบรับซ่อม (รับเครื่อง)</h1>
          <p className="text-sm text-slate-600 mt-1">
            เปิดใบงานซ่อมใหม่สำหรับเครื่องที่ซื้อจากร้านหรือเครื่องนอกร้าน พร้อมสร้างรหัสติดตามอัตโนมัติ
          </p>
        </div>
        <Link
          to="/repairs"
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 self-start"
        >
          ← กลับกระดานงานซ่อม
        </Link>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
        {submitError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Customer */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="intake-customer-search"
                className="block text-sm font-medium text-slate-700"
              >
                1. ลูกค้า *
              </label>
              <button
                type="button"
                onClick={() => {
                  setCustomerModalError(null);
                  setIsCustomerModalOpen(true);
                }}
                className="text-xs font-semibold text-sky-600 hover:text-sky-700 cursor-pointer"
              >
                + เพิ่มลูกค้าใหม่
              </button>
            </div>
            <input
              id="intake-customer-search"
              type="text"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
            <select
              required
              value={selectedCustomerId}
              onChange={(e) =>
                setSelectedCustomerId(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            >
              <option value="">
                {isLoading
                  ? 'กำลังโหลดรายชื่อลูกค้า...'
                  : `-- เลือกลูกค้า (${filteredCustomers.length} ราย) --`}
              </option>
              {filteredCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          {/* Device Mode */}
          <div className="space-y-3">
            <span className="block text-sm font-medium text-slate-700">
              2. ข้อมูลเครื่องส่งซ่อม *
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeviceMode('existing')}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  deviceMode === 'existing'
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                เลือกเครื่องที่มีในระบบ
              </button>
              <button
                type="button"
                onClick={() => setDeviceMode('external')}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  deviceMode === 'external'
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                กรอก IMEI / เครื่องนอกร้าน
              </button>
            </div>

            {deviceMode === 'existing' ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value)}
                  placeholder="ค้นหาเลข IMEI หรือชื่อรุ่น..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
                <select
                  value={selectedDeviceId}
                  onChange={(e) =>
                    setSelectedDeviceId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                >
                  <option value="">
                    {isLoading
                      ? 'กำลังโหลดเครื่องในระบบ...'
                      : `-- เลือกเครื่อง (${filteredDevices.length} เครื่อง) --`}
                  </option>
                  {filteredDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.imei} —{' '}
                      {d.product
                        ? `${d.product.brand} ${d.product.model}`
                        : d.modelName || 'เครื่องนอกร้าน'}{' '}
                      ({d.status === 'sold' ? 'ขายจากร้าน' : 'เครื่องนอกร้าน'})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <label
                    htmlFor="external-imei"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    เลข IMEI (อย่างน้อย 10 หลัก) *
                  </label>
                  <input
                    id="external-imei"
                    type="text"
                    value={externalImei}
                    onChange={(e) => setExternalImei(e.target.value)}
                    placeholder="356789000011112"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="external-model"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    ยี่ห้อ / รุ่นเครื่อง *
                  </label>
                  <input
                    id="external-model"
                    type="text"
                    value={externalModelName}
                    onChange={(e) => setExternalModelName(e.target.value)}
                    placeholder="iPhone 14 Pro"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Symptom */}
          <div>
            <label
              htmlFor="repair-symptom"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              3. อาการเสียเบื้องต้น *
            </label>
            <textarea
              id="repair-symptom"
              required
              rows={3}
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              placeholder="เช่น หน้าจอแตก ทัชสกรีนไม่ติด แบตเตอรี่บวม..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          {/* Optional Technician */}
          <div>
            <label
              htmlFor="intake-tech"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              4. มอบหมายช่างซ่อม (ไม่บังคับ — กำหนดภายหลังได้)
            </label>
            <select
              id="intake-tech"
              value={technicianId}
              onChange={(e) =>
                setTechnicianId(e.target.value ? Number(e.target.value) : '')
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            >
              <option value="">-- ยังไม่มอบหมายช่าง --</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.user.fullName}
                  {tech.specialty ? ` (${tech.specialty})` : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isLoading}
            className="w-full rounded-xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isSubmitting ? 'กำลังเปิดใบรับซ่อม...' : 'บันทึกใบรับซ่อม'}
          </button>
        </form>
      </section>

      {/* Add Customer Modal */}
      <Modal
        open={isCustomerModalOpen}
        title="เพิ่มลูกค้าใหม่ (Walk-in)"
        onClose={() => setIsCustomerModalOpen(false)}
      >
        {customerModalError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {customerModalError}
          </div>
        )}
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          <div>
            <label
              htmlFor="intake-new-cust-name"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              ชื่อ-นามสกุล *
            </label>
            <input
              id="intake-new-cust-name"
              type="text"
              required
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div>
            <label
              htmlFor="intake-new-cust-phone"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              เบอร์โทรศัพท์ *
            </label>
            <input
              id="intake-new-cust-phone"
              type="tel"
              required
              minLength={9}
              maxLength={15}
              value={newCustomerPhone}
              onChange={(e) => setNewCustomerPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div>
            <label
              htmlFor="intake-new-cust-email"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              อีเมล (ไม่บังคับ)
            </label>
            <input
              id="intake-new-cust-email"
              type="email"
              value={newCustomerEmail}
              onChange={(e) => setNewCustomerEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCustomerModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isCreatingCustomer}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isCreatingCustomer ? 'กำลังบันทึก...' : 'บันทึกลูกค้า'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Created Confirmation Modal */}
      <Modal
        open={Boolean(createdJob)}
        title="เปิดใบรับซ่อมสำเร็จ"
        onClose={() => setCreatedJob(null)}
      >
        {createdJob && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-emerald-800">เลขที่ใบรับซ่อม</span>
                <span className="font-mono font-bold text-emerald-950">
                  {createdJob.jobNo}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-emerald-800">วันที่รับเครื่อง</span>
                <span className="text-emerald-950">
                  {formatDateTime(createdJob.receivedAt)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">ลูกค้า</span>
                <span className="font-medium text-slate-900">
                  {createdJob.customer.name} ({createdJob.customer.phone})
                </span>
              </div>
              <div className="flex justify-between gap-2 items-center">
                <span className="text-slate-500">เครื่อง / IMEI</span>
                <div className="text-right">
                  <div className="font-medium text-slate-900">
                    {createdJob.device.product
                      ? `${createdJob.device.product.brand} ${createdJob.device.product.model}`
                      : createdJob.device.modelName || '-'}
                  </div>
                  <div className="font-mono text-xs text-slate-500 flex items-center justify-end gap-2 mt-0.5">
                    <span>{createdJob.device.imei}</span>
                    <DeviceStatusBadge status={createdJob.device.status} />
                  </div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-500 block mb-0.5">อาการเสีย:</span>
                <p className="text-slate-900">{createdJob.symptom}</p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                ลิงก์ติดตามงานซ่อมสำหรับลูกค้า
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/track/${createdJob.trackingToken}`}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyTrackingUrl(createdJob.trackingToken)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {copiedToken ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
              {createdJobQr && (
                <div className="pt-2 flex flex-col items-center gap-1">
                  <img
                    src={createdJobQr}
                    alt="QR Code ติดตามงานซ่อม"
                    className="w-36 h-36 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <span className="text-[11px] text-slate-500">
                    สแกน QR Code เพื่อติดตามสถานะงานซ่อม
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Link
                to={`/track/${createdJob.trackingToken}`}
                className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-medium text-sky-700 hover:bg-sky-100"
              >
                เปิดหน้าติดตามงาน
              </Link>
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={async () => {
                  setIsDownloadingPdf(true);
                  try {
                    const blob = await getRepairReceiptPdfApi(createdJob.id);
                    openPdfBlobInNewTab(blob, `${createdJob.jobNo}.pdf`);
                  } finally {
                    setIsDownloadingPdf(false);
                  }
                }}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
              >
                {isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                พิมพ์ใบรับซ่อม
              </button>
              <Link
                to={`/repairs/${createdJob.id}`}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                ไปหน้าจัดการใบงาน
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
