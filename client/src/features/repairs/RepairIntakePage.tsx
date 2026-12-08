import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type TouchEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  createRepairJobApi,
  getRepairQrApi,
  getRepairReceiptPdfApi,
  listTechniciansApi,
} from '../../api/repairs.api';
import {
  checkWarrantyApi,
  createCustomerApi,
  listCustomersApi,
  listDevicesApi,
} from '../../api/sales.api';
import {
  formatDate,
  formatDateTime,
  openPdfBlobInNewTab,
} from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { DeviceStatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import {
  DEVICE_STATUS,
  type Customer,
  type Device,
  type RepairJob,
  type Technician,
  type WarrantyCheckResponse,
} from '../../types';

type DeviceMode = 'existing' | 'external';

const SYMPTOM_TAGS = [
  'จอแตก',
  'แบตเสื่อม',
  'ชาร์จไม่เข้า',
  'โดนน้ำ',
  'กล้องเสีย',
  'ลำโพงไม่มีเสียง',
];

interface DamageMark {
  side: 'front' | 'back';
  x: number;
  y: number;
}

export function RepairIntakePage() {
  const { addToast } = useToast();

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

  // Live warranty check preview
  const [warrantyPreview, setWarrantyPreview] =
    useState<WarrantyCheckResponse | null>(null);
  const [isCheckingWarranty, setIsCheckingWarranty] = useState(false);

  // Symptom, quick tags & interactive damage marks
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [symptom, setSymptom] = useState('');
  const [technicianId, setTechnicianId] = useState<number | ''>('');
  const [damageMarks, setDamageMarks] = useState<DamageMark[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Signature pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSigned, setHasSigned] = useState(false);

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
    Promise.all([listCustomersApi(), listDevicesApi(), listTechniciansApi()])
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
        if (!cancelled) setIsLoading(false);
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

  const activeImeiToCheck = useMemo(() => {
    if (deviceMode === 'existing') {
      return devices.find((d) => d.id === selectedDeviceId)?.imei ?? '';
    }
    return externalImei.trim();
  }, [deviceMode, devices, selectedDeviceId, externalImei]);

  async function handleCheckWarranty() {
    if (!activeImeiToCheck || activeImeiToCheck.length < 10) {
      addToast('ระบุเลข IMEI ก่อนตรวจสอบ', 'กรุณาเลือกเครื่องหรือกรอก IMEI', 'warning');
      return;
    }
    setIsCheckingWarranty(true);
    try {
      const res = await checkWarrantyApi(activeImeiToCheck);
      setWarrantyPreview(res.data ?? null);
    } catch {
      setWarrantyPreview(null);
      addToast(
        'ไม่พบประวัติในระบบ',
        `IMEI ${activeImeiToCheck} เป็นเครื่องนอกระบบหรือยังไม่มีประวัติประกัน`,
        'info',
      );
    } finally {
      setIsCheckingWarranty(false);
    }
  }

  function handleDiagramClick(
    side: 'front' | 'back',
    e: MouseEvent<HTMLDivElement>,
  ) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setDamageMarks((prev) => [...prev, { side, x, y }]);
  }

  function getPointFromEvent(
    e: MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement,
  ) {
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e && e.touches.length > 0) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    const mouseEvent = e as MouseEvent<HTMLCanvasElement>;
    return {
      x: mouseEvent.clientX - rect.left,
      y: mouseEvent.clientY - rect.top,
    };
  }

  function startDraw(
    e: MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>,
  ) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPointFromEvent(e, canvas);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    setIsDrawing(true);
    setHasSigned(true);
  }

  function drawMove(
    e: MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>,
  ) {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPointFromEvent(e, canvas);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
  }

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

    const markSummary =
      damageMarks.length > 0
        ? ` [จุดตำหนิ: ด้านหน้า ${damageMarks.filter((m) => m.side === 'front').length} จุด, ด้านหลัง ${damageMarks.filter((m) => m.side === 'back').length} จุด]`
        : '';
    const combinedSymptom = [
      ...selectedTags,
      symptom.trim(),
    ]
      .filter(Boolean)
      .join(', ');

    if (!combinedSymptom) {
      setSubmitError('กรุณาระบุอาการเสียหรือเลือกแท็กอาการ');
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
        symptom: `${combinedSymptom}${markSummary}`,
        ...(technicianId ? { technicianId } : {}),
      });

      if (res.data) {
        const job = res.data;
        setCreatedJob(job);
        setCreatedJobQr(null);
        setCopiedToken(false);
        setSymptom('');
        setSelectedTags([]);
        setDamageMarks([]);
        clearSignature();
        setSelectedDeviceId('');
        setExternalImei('');
        setExternalModelName('');
        setTechnicianId('');
        setWarrantyPreview(null);

        addToast(
          'เปิดใบรับซ่อมสำเร็จ',
          `เลขที่ ${job.jobNo} พร้อมสร้าง QR Code ติดตามงานแล้ว`,
          'sms',
        );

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
        addToast('เพิ่มลูกค้าใหม่สำเร็จ', created.name, 'success');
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

  async function handleDownloadPdf(job: RepairJob) {
    setIsDownloadingPdf(true);
    try {
      const blob = await getRepairReceiptPdfApi(job.id);
      openPdfBlobInNewTab(blob, `repair-${job.jobNo}.pdf`);
    } catch (err) {
      addToast(
        'ดาวน์โหลดใบรับซ่อมไม่สำเร็จ',
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้าง PDF',
        'warning',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  async function handleCopyTrackingUrl(token: string) {
    const url = `${window.location.origin}/track/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(true);
      addToast('คัดลอกลิงก์แล้ว', url, 'info');
    } catch {
      setCopiedToken(false);
    }
  }

  const activeWarrantyItem =
    warrantyPreview?.warranties.find((w) => w.isActive) ?? null;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-blue-600" /> เปิดใบรับซ่อมใหม่
            (Repair Intake)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            กรอกข้อมูล 4 ขั้นตอน เพื่อออกใบรับซ่อม PDF พร้อม QR Code
            ให้ลูกค้าติดตามงาน
          </p>
        </div>
        <Link
          to="/repairs"
          className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start"
        >
          ← กลับกระดานงานซ่อม
        </Link>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          กำลังโหลดข้อมูลลูกค้าและเครื่อง...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {submitError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {submitError}
            </div>
          )}

          {/* Step 1: Customer */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">
                  1
                </span>
                ข้อมูลลูกค้า
              </h2>
              <button
                type="button"
                onClick={() => setIsCustomerModalOpen(true)}
                className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> เพิ่มลูกค้าใหม่
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ค้นหาชื่อหรือเบอร์โทร
                </label>
                <input
                  type="text"
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  placeholder="พิมพ์ชื่อหรือเบอร์โทรลูกค้า..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  เลือกลูกค้า
                </label>
                <select
                  required
                  value={selectedCustomerId}
                  onChange={(e) =>
                    setSelectedCustomerId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                >
                  <option value="">-- เลือกลูกค้า --</option>
                  {filteredCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Step 2: Device & IMEI + Live Warranty Check */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">
                  2
                </span>
                ข้อมูลเครื่อง &amp; เช็กประกันอัตโนมัติ
              </h2>
              <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setDeviceMode('existing');
                    setWarrantyPreview(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    deviceMode === 'existing'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  เครื่องในระบบ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeviceMode('external');
                    setWarrantyPreview(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    deviceMode === 'external'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  เครื่องนอกร้าน (Walk-in)
                </button>
              </div>
            </div>

            {deviceMode === 'existing' ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ค้นหาจาก IMEI หรือรุ่น
                  </label>
                  <input
                    type="text"
                    value={deviceFilter}
                    onChange={(e) => setDeviceFilter(e.target.value)}
                    placeholder="กรอง IMEI หรือชื่อรุ่น..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลือกเครื่อง
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => {
                        setSelectedDeviceId(
                          e.target.value ? Number(e.target.value) : '',
                        );
                        setWarrantyPreview(null);
                      }}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">-- เลือกเครื่อง --</option>
                      {filteredDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.imei} ·{' '}
                          {d.product
                            ? `${d.product.brand} ${d.product.model}`
                            : d.modelName || 'ไม่ระบุรุ่น'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isCheckingWarranty}
                      onClick={() => void handleCheckWarranty()}
                      className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {isCheckingWarranty ? 'กำลังเช็ก...' : 'เช็กประกัน'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลข IMEI / Serial เครื่องนอกร้าน
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={externalImei}
                      onChange={(e) => {
                        setExternalImei(e.target.value);
                        setWarrantyPreview(null);
                      }}
                      placeholder="เช่น 359100000000099"
                      className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={isCheckingWarranty}
                      onClick={() => void handleCheckWarranty()}
                      className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {isCheckingWarranty ? 'กำลังเช็ก...' : 'เช็กประกัน'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ชื่อรุ่นเครื่อง
                  </label>
                  <input
                    type="text"
                    value={externalModelName}
                    onChange={(e) => setExternalModelName(e.target.value)}
                    placeholder="เช่น iPhone 14 Pro 256GB"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>
            )}

            {warrantyPreview && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
                  activeWarrantyItem
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {activeWarrantyItem
                    ? `อยู่ในประกัน (${activeWarrantyItem.type === 'sale' ? 'ประกันการขาย' : 'ประกันซ่อม'}) ถึง ${formatDate(activeWarrantyItem.endDate)} — เหลือ ${activeWarrantyItem.daysRemaining} วัน`
                    : 'ไม่อยู่ในระยะประกัน / หมดอายุแล้ว'}
                </span>
                <DeviceStatusBadge status={warrantyPreview.device.status} />
              </div>
            )}
          </div>

          {/* Step 3: Symptom Tags & Interactive Damage Map */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">
                3
              </span>
              อาการเสีย &amp; มาร์กจุดรอยตำหนิก่อนรับซ่อม
            </h2>

            <div className="flex flex-wrap gap-2">
              {SYMPTOM_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    type="button"
                    key={tag}
                    onClick={() =>
                      setSelectedTags((prev) =>
                        prev.includes(tag)
                          ? prev.filter((t) => t !== tag)
                          : [...prev, tag],
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  รายละเอียดอาการเพิ่มเติม
                </label>
                <textarea
                  rows={5}
                  value={symptom}
                  onChange={(e) => setSymptom(e.target.value)}
                  placeholder="ระบุอาการที่ลูกค้าแจ้ง สภาพตัวเครื่อง อุปกรณ์ที่ฝากไว้..."
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    คลิกบนรูปเพื่อมาร์กรอยขีดข่วน/รอยบุบ ({damageMarks.length})
                  </span>
                  {damageMarks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDamageMarks([])}
                      className="text-[11px] text-red-500 hover:underline cursor-pointer"
                    >
                      ล้างจุด
                    </button>
                  )}
                </div>
                <div className="flex justify-center gap-6">
                  {(['front', 'back'] as const).map((side) => (
                    <div key={side} className="text-center">
                      <div
                        onClick={(e) => handleDiagramClick(side, e)}
                        className="w-24 h-40 bg-white border-2 border-slate-400 rounded-2xl relative cursor-crosshair shadow-inner"
                      >
                        {side === 'front' ? (
                          <div className="w-8 h-1.5 bg-slate-300 rounded-full mx-auto mt-2" />
                        ) : (
                          <div className="w-8 h-8 border border-slate-300 rounded-lg m-2 bg-slate-50" />
                        )}
                        {damageMarks
                          .filter((m) => m.side === side)
                          .map((m, idx) => (
                            <span
                              key={idx}
                              style={{ left: `${m.x}%`, top: `${m.y}%` }}
                              className="w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded-full bg-red-500/80 border border-white absolute pointer-events-none"
                            />
                          ))}
                      </div>
                      <span className="text-[11px] text-slate-500 mt-1 block">
                        {side === 'front' ? 'ด้านหน้า' : 'ด้านหลัง'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Step 4: Technician & Signature */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">
                4
              </span>
              มอบหมายช่าง &amp; ลายเซ็นยืนยันรับเครื่อง
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ช่างผู้รับผิดชอบ (เลือกภายหลังได้)
                </label>
                <select
                  value={technicianId}
                  onChange={(e) =>
                    setTechnicianId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                >
                  <option value="">-- ยังไม่มอบหมายช่าง --</option>
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.user.fullName}
                      {t.specialty ? ` (${t.specialty})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-600">
                    ลายเซ็นลูกค้ายืนยันสภาพเครื่อง (สำหรับพิมพ์)
                  </label>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="text-[11px] text-slate-500 hover:text-red-500 cursor-pointer"
                  >
                    ล้างลายเซ็น
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={320}
                  height={100}
                  onMouseDown={startDraw}
                  onMouseMove={drawMove}
                  onMouseUp={() => setIsDrawing(false)}
                  onMouseLeave={() => setIsDrawing(false)}
                  onTouchStart={startDraw}
                  onTouchMove={drawMove}
                  onTouchEnd={() => setIsDrawing(false)}
                  className="w-full h-24 bg-slate-50 border border-dashed border-slate-300 rounded-xl cursor-crosshair touch-none"
                />
                {!hasSigned && (
                  <div className="text-[11px] text-slate-400 mt-1">
                    ใช้เมาส์หรือนิ้วเซ็นในกรอบด้านบน (ไม่บังคับ)
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl text-sm shadow-md flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {isSubmitting
                ? 'กำลังบันทึกใบรับซ่อม...'
                : 'บันทึกและออกใบรับซ่อม + QR Code'}
            </button>
          </div>
        </form>
      )}

      {/* Walk-in Customer Modal */}
      <Modal
        open={isCustomerModalOpen}
        title="เพิ่มลูกค้าใหม่"
        onClose={() => setIsCustomerModalOpen(false)}
      >
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          {customerModalError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {customerModalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ชื่อ-นามสกุล
            </label>
            <input
              required
              type="text"
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เบอร์โทรศัพท์
            </label>
            <input
              required
              type="text"
              value={newCustomerPhone}
              onChange={(e) => setNewCustomerPhone(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              อีเมล (ไม่บังคับ)
            </label>
            <input
              type="email"
              value={newCustomerEmail}
              onChange={(e) => setNewCustomerEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCustomerModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isCreatingCustomer}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isCreatingCustomer ? 'กำลังบันทึก...' : 'บันทึกลูกค้า'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Created Job Confirmation + QR + PDF Modal */}
      <Modal
        open={Boolean(createdJob)}
        title="เปิดใบรับซ่อมสำเร็จ (Repair Receipt)"
        onClose={() => setCreatedJob(null)}
        maxWidthClass="max-w-md"
      >
        {createdJob && (
          <div className="space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" /> บันทึกงานเข้าระบบแล้ว
                </div>
                <div className="text-xl font-bold text-blue-600 tabular-nums mt-1">
                  {createdJob.jobNo}
                </div>
                <div className="text-xs text-slate-500">
                  {formatDateTime(createdJob.receivedAt)}
                </div>
              </div>
              <Link
                to={`/track/${createdJob.trackingToken}`}
                target="_blank"
                className="p-2 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-400 rounded-xl text-center transition-colors"
                title="เปิดหน้าติดตามงานลูกค้า"
              >
                {createdJobQr ? (
                  <img
                    src={createdJobQr}
                    alt="QR ติดตามงาน"
                    className="w-16 h-16 mx-auto"
                  />
                ) : (
                  <QrCode className="w-14 h-14 text-slate-700 mx-auto" />
                )}
                <div className="text-[10px] font-bold text-blue-600 mt-1">
                  สแกนติดตาม
                </div>
              </Link>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl text-xs space-y-2 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">ลูกค้า:</span>
                <span className="font-bold text-slate-900">
                  {createdJob.customer.name} ({createdJob.customer.phone})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">รุ่น / IMEI:</span>
                <span className="font-semibold tabular-nums text-right">
                  {createdJob.device.product
                    ? `${createdJob.device.product.brand} ${createdJob.device.product.model}`
                    : createdJob.device.modelName || '-'}{' '}
                  ({createdJob.device.imei})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tracking Token:</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyTrackingUrl(createdJob.trackingToken)
                  }
                  className="font-mono font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {createdJob.trackingToken}{' '}
                  <Copy className="w-3 h-3" />
                  {copiedToken && (
                    <span className="text-[10px] text-emerald-600">คัดลอกแล้ว</span>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={() => void handleDownloadPdf(createdJob)}
                className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {isDownloadingPdf ? 'กำลังสร้าง...' : 'ใบรับซ่อม PDF'}
              </button>
              <Link
                to={`/repairs/${createdJob.id}`}
                onClick={() => setCreatedJob(null)}
                className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" /> จัดการใบงาน
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
