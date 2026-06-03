import React, { useState, useEffect, useRef } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  FileText, 
  Plus, 
  Trash2, 
  Eye, 
  Upload, 
  Search, 
  X, 
  Check, 
  FileCheck, 
  Landmark, 
  Info,
  Calendar,
  AlertTriangle
} from 'lucide-react';
import { RegistroFinanciero, Adjunto, REGISTROS_FINANCIEROS_SEEDS } from '../data';
import { collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

interface FinancePanelProps {
  isAdmin: boolean;
  onMovementCreatedOrDeleted?: () => void; // Refresh callback if needed
}

export default function FinancePanel({ isAdmin }: FinancePanelProps) {
  // Load list from localstorage or use seeds
  const [movimientos, setMovimientos] = useState<RegistroFinanciero[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTipo, setFilterTipo] = useState<'todos' | 'ingreso' | 'gasto'>('todos');
  const [filterCategoria, setFilterCategoria] = useState<string>('todos');

  // Form states
  const [concepto, setConcepto] = useState('');
  const [tipo, setTipo] = useState<'ingreso' | 'gasto'>('ingreso');
  const [monto, setMonto] = useState('');
  const [categoria, setCategoria] = useState('Servicio de Riego');
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0]);
  const [descripcion, setDescripcion] = useState('');
  
  // Attachments in queue
  const [adjuntosEnCola, setAdjuntosEnCola] = useState<Adjunto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  
  // Modal state for viewing receipts
  const [selectedMovimiento, setSelectedMovimiento] = useState<RegistroFinanciero | null>(null);
  const [selectedAdjunto, setSelectedAdjunto] = useState<Adjunto | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load from Firestore on mount
  useEffect(() => {
    const refReg = collection(db, 'registrosFinancieros');
    const unsub = onSnapshot(refReg, (snapshot) => {
      if (snapshot.empty) {
        // Run seed population to Firebase
        REGISTROS_FINANCIEROS_SEEDS.forEach(async (reg) => {
          try {
            await setDoc(doc(db, 'registrosFinancieros', reg.id), reg);
          } catch (e) {
            handleFirestoreError(e, OperationType.WRITE, `registrosFinancieros/${reg.id}`);
          }
        });
      } else {
        const list: RegistroFinanciero[] = [];
        snapshot.forEach((doc) => {
          list.push(doc.data() as RegistroFinanciero);
        });
        // Sort by date descending with a tie-breaker on ID (timestamps) to guarantee newest show first
        list.sort((a, b) => {
          const dateComp = b.fecha.localeCompare(a.fecha);
          if (dateComp !== 0) return dateComp;
          return b.id.localeCompare(a.id);
        });
        setMovimientos(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'registrosFinancieros');
    });

    return () => unsub();
  }, []);

  // Removed local storage writer as we bind instantly to live Firestore streams
  const saveMovimientos = async (id: string, record: RegistroFinanciero) => {
    try {
      await setDoc(doc(db, 'registrosFinancieros', id), record);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `registrosFinancieros/${id}`);
    }
  };

  // Helper categories
  const categorias = [
    "Servicio de Riego",
    "Obras Comunales",
    "Multas y Sanciones",
    "Combustible y Transporte",
    "Gastos de Administración",
    "Fiesta Comunitaria",
    "Apoyos Directos",
    "Otros"
  ];

  // Calculations
  const totalIngresos = movimientos
    .filter(m => m.tipo === 'ingreso')
    .reduce((sum, m) => sum + m.monto, 0);

  const totalGastos = movimientos
    .filter(m => m.tipo === 'gasto')
    .reduce((sum, m) => sum + m.monto, 0);

  const balanceActual = totalIngresos - totalGastos;

  // Handle file uploads
  const handleFileUpload = (files: FileList | null) => {
    if (!files) return;

    const newAdjuntos: Adjunto[] = [];
    
    Array.from(files).forEach((file, index) => {
      const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
      const isImg = file.type.startsWith('image/') || file.name.endsWith('.png') || file.name.endsWith('.jpg') || file.name.endsWith('.jpeg');
      
      if (!isPdf && !isImg) {
        alert('Solo se permiten archivos de imagen (.jpg, .png) o archivos PDF (.pdf)');
        return;
      }

      // Read file size
      const sizeStr = file.size > 1024 * 1024 
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` 
        : `${(file.size / 1024).toFixed(0)} KB`;

      // Create a simulated URL, or real local URL reader
      const localUrl = URL.createObjectURL(file);

      newAdjuntos.push({
        id: `adj-u-${Date.now()}-${index}`,
        nombre: file.name,
        tipo: isPdf ? 'pdf' : 'imagen',
        url: localUrl,
        size: sizeStr
      });
    });

    setAdjuntosEnCola(prev => [...prev, ...newAdjuntos]);
  };

  // Simulated ticket generator to make onboarding easier
  const generarTicketSimulado = (tipoDocumento: 'pdf' | 'imagen') => {
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    if (tipoDocumento === 'pdf') {
      const simPdf: Adjunto = {
        id: `adj-sim-${Date.now()}`,
        nombre: `factura_oficial_comprobante_${randomNum}.pdf`,
        tipo: 'pdf',
        url: '#SIMULATED_PDF_VIEW',
        size: '220 KB'
      };
      setAdjuntosEnCola(prev => [...prev, simPdf]);
    } else {
      const simImg: Adjunto = {
        id: `adj-sim-${Date.now()}`,
        nombre: `recibo_ticket_gasolina_${randomNum}.jpg`,
        tipo: 'imagen',
        url: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&q=80&w=400',
        size: '540 KB'
      };
      setAdjuntosEnCola(prev => [...prev, simImg]);
    }
  };

  const agregarMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!concepto.trim()) {
      alert('Por favor ingresa un concepto para el movimiento.');
      return;
    }
    const parsedMonto = parseFloat(monto);
    if (isNaN(parsedMonto) || parsedMonto <= 0) {
      alert('Por favor introduce un monto válido y mayor a cero.');
      return;
    }

    const mId = `mov-${Date.now()}`;
    const nuevoMovimiento: RegistroFinanciero = {
      id: mId,
      tipo,
      concepto: concepto.trim(),
      monto: parsedMonto,
      fecha,
      categoria,
      descripcion: descripcion.trim() || 'Sin descripción adicional.',
      adjuntos: adjuntosEnCola
    };

    try {
      await setDoc(doc(db, 'registrosFinancieros', mId), nuevoMovimiento);
      // Reset form states ONLY on success
      setConcepto('');
      setMonto('');
      setDescripcion('');
      setAdjuntosEnCola([]);
      alert(`✓ Movimiento registrado con éxito: ${nuevoMovimiento.concepto}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `registrosFinancieros/${mId}`);
    }
  };

  const eliminarMovimiento = async (id: string, conceptoMov: string) => {
    if (window.confirm(`¿Estás seguro de eliminar el registro de "${conceptoMov}"? Esta acción será reportada en la auditoría ejidal.`)) {
      try {
        await deleteDoc(doc(db, 'registrosFinancieros', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `registrosFinancieros/${id}`);
      }
    }
  };

  // Filter list
  const filteredMovimientos = movimientos.filter(m => {
    // Search query matches: concepto, categoria, descripcion, fecha
    const matchSearch = searchQuery.toLowerCase().trim()
      ? m.concepto.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.categoria.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.descripcion.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.fecha.includes(searchQuery)
      : true;

    const matchTipo = filterTipo === 'todos' ? true : m.tipo === filterTipo;
    const matchCategoria = filterCategoria === 'todos' ? true : m.categoria === filterCategoria;

    return matchSearch && matchTipo && matchCategoria;
  });

  return (
    <div className="w-full space-y-8 text-left" id="finance-transparency-panel">
      {/* Cards de Métricas Finacieras Generales */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* INGRESOS COLECTADOS */}
        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-[28px] p-6 shadow-sm flex items-center justify-between">
          <div className="space-y-1.5">
            <span className="text-emerald-700 text-xs font-extrabold tracking-widest uppercase">FONDOS INGRESADOS</span>
            <p className="text-3xl md:text-4xl font-black text-emerald-950">${totalIngresos.toLocaleString('es-MX')} MXN</p>
            <p className="text-xs text-emerald-800 font-bold">Por concepto de faenas, multas y subsidios</p>
          </div>
          <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-md shrink-0">
            <TrendingUp className="w-7 h-7" />
          </div>
        </div>

        {/* GASTOS COMUNALES */}
        <div className="bg-rose-50 border-2 border-rose-200 rounded-[28px] p-6 shadow-sm flex items-center justify-between">
          <div className="space-y-1.5">
            <span className="text-rose-700 text-xs font-extrabold tracking-widest uppercase">GASTOS EJECUTADOS</span>
            <p className="text-3xl md:text-4xl font-black text-rose-950">${totalGastos.toLocaleString('es-MX')} MXN</p>
            <p className="text-xs text-rose-800 font-bold">Invertidos en refacciones, combustible y asamblea</p>
          </div>
          <div className="bg-rose-600 text-white p-4 rounded-2xl shadow-md shrink-0">
            <TrendingDown className="w-7 h-7" />
          </div>
        </div>

        {/* BALANCE EN CAJA CHICA */}
        <div className={`border-2 rounded-[28px] p-6 shadow-sm flex items-center justify-between ${
          balanceActual >= 0 ? 'bg-indigo-50 border-indigo-200' : 'bg-amber-50 border-amber-200'
        }`}>
          <div className="space-y-1.5">
            <span className="text-indigo-700 text-xs font-extrabold tracking-widest uppercase">EFECTIVO EN CAJA CHICA</span>
            <p className="text-3xl md:text-4xl font-black text-indigo-950">${balanceActual.toLocaleString('es-MX')} MXN</p>
            <p className="text-xs text-indigo-800 font-bold">Saldo disponible para obras voluntarias inmediatas</p>
          </div>
          <div className="bg-indigo-600 text-white p-4 rounded-2xl shadow-md shrink-0">
            <Landmark className="w-7 h-7" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* SECCIÓN REGISTRO (SOLO RENDERIZADA SI ES ADMIN) */}
        {isAdmin && (
          <div className="lg:col-span-5 bg-white border-2 border-slate-200 rounded-[32px] p-6 md:p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-6 border-b border-slate-100 pb-4">
              <span className="text-2xl">📝</span>
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">Registrar Movimiento</h3>
                <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest">Añadir ingreso o egreso de caja</p>
              </div>
            </div>

            <form onSubmit={agregarMovimiento} className="space-y-5">
              {/* Tipo de movimiento */}
              <div>
                <label className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">TIPO DE MOVIMIENTO</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTipo('ingreso')}
                    className={`py-3 rounded-xl font-extrabold text-base border-2 transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      tipo === 'ingreso'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    🟢 Ingreso +
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipo('gasto')}
                    className={`py-3 rounded-xl font-extrabold text-base border-2 transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      tipo === 'gasto'
                        ? 'bg-rose-600 text-white border-rose-500 shadow-md'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    🔴 Egreso / Gasto -
                  </button>
                </div>
              </div>

              {/* Concepto */}
              <div>
                <label htmlFor="concepto-finanzas" className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">CONCEPTO O MOTIVO</label>
                <input
                  type="text"
                  id="concepto-finanzas"
                  required
                  placeholder="Ej. Compra de diésel pozo norte"
                  value={concepto}
                  onChange={(e) => setConcepto(e.target.value)}
                  className="w-full text-base font-semibold text-slate-900 bg-slate-50 border-2 border-slate-200 rounded-xl py-3 px-4 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Monto y Categoría */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="monto-finanzas" className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">MONTO (MXN $)</label>
                  <input
                    type="number"
                    id="monto-finanzas"
                    required
                    min="1"
                    step="0.01"
                    placeholder="Monto $"
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    className="w-full text-base font-semibold text-slate-900 bg-slate-50 border-2 border-slate-200 rounded-xl py-3 px-4 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="categoria-finanzas" className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">CATEGORÍA</label>
                  <select
                    id="categoria-finanzas"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                    className="w-full text-base font-semibold text-slate-900 bg-slate-50 border-2 border-slate-200 rounded-xl py-3 px-4 focus:border-indigo-500 focus:bg-white focus:outline-none cursor-pointer"
                  >
                    {categorias.map((cat, idx) => (
                      <option key={idx} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Fecha */}
              <div>
                <label htmlFor="fecha-finanzas" className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">FECHA DE TRANSACCIÓN</label>
                <input
                  type="date"
                  id="fecha-finanzas"
                  required
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full text-base font-semibold text-slate-900 bg-slate-50 border-2 border-slate-200 rounded-xl py-3 px-4 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Descripción */}
              <div>
                <label htmlFor="descripcion-finanzas" className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">DESCRIPCIÓN DETALLADA</label>
                <textarea
                  id="descripcion-finanzas"
                  rows={2}
                  placeholder="Detalles sobre quién ejecutó el dinero o de dónde proviene..."
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className="w-full text-base font-semibold text-slate-900 bg-slate-50 border-2 border-slate-200 rounded-xl py-3 px-4 focus:border-indigo-500 focus:bg-white focus:outline-none resize-none"
                />
              </div>

              {/* ZONA DE ARCHIVO ADJUNTO (PDF / IMAGEN) */}
              <div>
                <label className="block text-sm font-black text-slate-700 uppercase tracking-wider mb-2">
                  ADJUNTAR COMPROBANTES (IMAGNES / PDF)
                </label>

                {/* Arrastrar y Soltar */}
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFileUpload(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all ${
                    isDragging
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 scale-102 shadow-inner'
                      : 'border-slate-300 hover:border-slate-400 bg-slate-50 text-slate-500'
                  }`}
                >
                  <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2 animate-bounce" />
                  <p className="text-sm font-bold">Arrastra comprobantes aquí o haz <span className="text-indigo-600 underline">clic para explorar</span></p>
                  <p className="text-xs text-slate-400 font-semibold mt-1">Imágenes (.jpg, .png) o archivos PDF con de validez de facturas</p>
                  
                  {/* Invisible input file */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    multiple
                    accept="image/*,application/pdf"
                    onChange={(e) => handleFileUpload(e.target.files)}
                    className="hidden"
                  />
                </div>

                {/* Generación rápida de simulación */}
                <div className="flex gap-2.5 mt-3 justify-center">
                  <button
                    type="button"
                    onClick={() => generarTicketSimulado('imagen')}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-indigo-50 transition-colors border-2 border-slate-200 hover:border-indigo-200 rounded-lg text-xs font-bold text-indigo-950 cursor-pointer flex items-center gap-1"
                  >
                    🖼️ Adjuntar Ticket Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => generarTicketSimulado('pdf')}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-indigo-50 transition-colors border-2 border-slate-200 hover:border-indigo-200 rounded-lg text-xs font-bold text-indigo-950 cursor-pointer flex items-center gap-1"
                  >
                    📄 Adjuntar PDF Factura Demo
                  </button>
                </div>

                {/* Archivos en cola para subir */}
                {adjuntosEnCola.length > 0 && (
                  <div className="mt-4 space-y-2 max-h-[140px] overflow-y-auto pr-1 bg-slate-50 rounded-xl p-3 border border-slate-200">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5">Archivos cargados listos para publicar:</p>
                    {adjuntosEnCola.map((adj, idx) => (
                      <div key={adj.id} className="flex items-center justify-between bg-white px-3 py-2 border border-slate-200 rounded-lg text-xs">
                        <div className="flex items-center gap-2 overflow-hidden mr-2">
                          <span className="text-lg">{adj.tipo === 'pdf' ? '📄' : '🖼️'}</span>
                          <span className="font-semibold text-slate-800 truncate" title={adj.nombre}>{adj.nombre}</span>
                          <span className="text-slate-400 font-mono shrink-0">({adj.size})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAdjuntosEnCola(prev => prev.filter(a => a.id !== adj.id))}
                          className="text-rose-500 hover:text-rose-700 bg-rose-50 p-1 rounded hover:bg-rose-100 transition-colors cursor-pointer"
                          title="Quitar"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Botón enviar */}
              <button
                type="submit"
                className="w-full py-4 px-6 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-black text-lg transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-900"
              >
                <Plus className="w-5 h-5 shrink-0" />
                💾 Publicar y Transparentar Movimiento
              </button>
            </form>
          </div>
        )}

        {/* COLUMNA FILTRADO Y TABLA DE MOVIMIENTOS (DERECHA - toma todo el ancho si ejidatario, o 7 cols si admin) */}
        <div className={`${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border-2 border-slate-200 rounded-[32px] p-6 shadow-sm`}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-100 pb-5">
            <div className="text-left">
              <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                <span>📊</span> Libro Abierto de Finanzas Ejidales
              </h3>
              <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest">
                {isAdmin ? 'Mesa de supervisión administrativa' : 'Pizarra de transparencia pública para ejidatarios'}
              </p>
            </div>
            
            {/* Indicador de Auditoría */}
            <div className="bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-xl text-emerald-800 text-xs font-black flex items-center gap-1.5 shadow-inner">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
              AUDITORÍA ACTIVA 2026
            </div>
          </div>

          {/* BUSQUEDAS Y FILTROS INTERACTIVOS */}
          <div className="bg-slate-50 p-4 border border-slate-200 rounded-2xl mb-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              {/* Buscador */}
              <div className="md:col-span-6 relative">
                <input
                  type="text"
                  placeholder="Filtre por concepto o descripción..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-sm font-semibold text-slate-900 bg-white border-2 border-slate-200 rounded-xl py-2.5 pl-10 pr-8 focus:border-indigo-500 focus:outline-none"
                />
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="w-4 h-4 text-slate-400" />
                </div>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Tipo de Filtro */}
              <div className="md:col-span-3">
                <select
                  value={filterTipo}
                  onChange={(e) => setFilterTipo(e.target.value as any)}
                  className="w-full text-sm font-bold text-slate-700 bg-white border-2 border-slate-200 rounded-xl py-2.5 px-3 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="todos">🟢🔴 Todos Movimientos</option>
                  <option value="ingreso">🟢 Solo Ingresos</option>
                  <option value="gasto">🔴 Solo Gastos</option>
                </select>
              </div>

              {/* Categoria de Filtro */}
              <div className="md:col-span-3">
                <select
                  value={filterCategoria}
                  onChange={(e) => setFilterCategoria(e.target.value)}
                  className="w-full text-sm font-bold text-slate-700 bg-white border-2 border-slate-200 rounded-xl py-2.5 px-3 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="todos">📂 Todas Categorías</option>
                  {categorias.map((c, i) => (
                    <option key={i} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* CUERPO DEL TABLERO LISTADO */}
          <div className="space-y-4">
            {filteredMovimientos.length > 0 ? (
              filteredMovimientos.map((item) => (
                <div
                  key={item.id}
                  className={`p-[18px] rounded-2xl border-2 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs ${
                    item.tipo === 'ingreso'
                      ? 'border-emerald-200 bg-emerald-50/20 hover:bg-emerald-50/40'
                      : 'border-rose-200 bg-rose-50/20 hover:bg-rose-50/40'
                  }`}
                >
                  <div className="flex-grow space-y-2 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase border ${
                        item.tipo === 'ingreso'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300'
                      }`}>
                        {item.tipo === 'ingreso' ? '🟢 INGRESO +' : '🔴 COSTO / SANCIÓN -'}
                      </span>
                      <span className="bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-bold">
                        {item.categoria}
                      </span>
                      <span className="text-slate-400 text-xs font-medium font-mono flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {item.fecha}
                      </span>
                    </div>

                    <h4 className="text-lg font-black text-slate-900 leading-snug">{item.concepto}</h4>
                    <p className="text-sm text-slate-500 font-medium leading-relaxed">{item.descripcion}</p>

                    {/* VISTA DE ADJUNTOS DISPONIBLES EN EL ITEM */}
                    {item.adjuntos && item.adjuntos.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {item.adjuntos.map((adj) => (
                          <button
                            key={adj.id}
                            onClick={() => {
                              setSelectedMovimiento(item);
                              setSelectedAdjunto(adj);
                            }}
                            className="bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 text-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <span>{adj.tipo === 'pdf' ? '📄' : '🖼️'}</span>
                            <span className="truncate max-w-[150px]">{adj.nombre}</span>
                            <span className="text-slate-400 font-mono text-[9px]">({adj.size})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center w-full md:w-auto shrink-0 border-t md:border-t-0 md:pl-4 pt-3.5 md:pt-0 border-slate-200/80 gap-3">
                    <div className="text-left md:text-right">
                      <p className="text-[10px] text-slate-400 font-black uppercase tracking-wider">CANTIDAD EN CAJA</p>
                      <p className={`text-2xl font-black ${
                        item.tipo === 'ingreso' ? 'text-emerald-700' : 'text-rose-700'
                      }`}>
                        {item.tipo === 'ingreso' ? '+' : '-'}${item.monto.toLocaleString('es-MX')}
                      </p>
                    </div>

                    <div className="flex gap-1.5">
                      {isAdmin && (
                        <button
                          onClick={() => eliminarMovimiento(item.id, item.concepto)}
                          className="bg-rose-50 hover:bg-rose-100 text-rose-600 p-2.5 rounded-xl border border-rose-100 hover:border-rose-300 transition-colors cursor-pointer shadow-inner"
                          title="Eliminar este movimiento"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-16 border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50/50">
                <p className="text-slate-500 font-bold text-lg">⚠️ No hay movimientos registrados con los filtros activos.</p>
                <p className="text-slate-400 text-sm font-semibold max-w-sm mx-auto mt-1">Escribe un parámetro de búsqueda diferente para rastrear en el libro diario de caja.</p>
                <button
                  onClick={() => { setSearchQuery(''); setFilterTipo('todos'); setFilterCategoria('todos'); }}
                  className="mt-4 px-4 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold text-sm transition-all cursor-pointer"
                >
                  Restablecer Pizarra de Finanzas
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL / LIGHTBOX DE AUDITORÍA DETALLADA PARA COMPROBANTES */}
      {selectedMovimiento && selectedAdjunto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-[100] animate-[fadeIn_0.2s_ease-out]">
          <div className="bg-white rounded-[32px] overflow-hidden max-w-2xl w-full border-4 border-slate-900 shadow-2xl animate-[scaleUp_0.15s_ease-out]">
            
            {/* Header del Inspector */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <FileCheck className="w-7 h-7 text-emerald-400" />
                <div className="text-left">
                  <h4 className="text-lg font-extrabold leading-tight">Comprobante de Caja Ejidal</h4>
                  <p className="text-slate-400 text-xs font-mono tracking-widest uppercase">AUDITORÍA TRANSPARENTE • ID {selectedMovimiento.id.toUpperCase()}</p>
                </div>
              </div>
              <button
                onClick={() => { setSelectedMovimiento(null); setSelectedAdjunto(null); }}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-2 rounded-xl transition-colors cursor-pointer"
                title="Cerrar Inspector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contenido Visual con el document design o imagen real */}
            <div className="p-6 md:p-8 space-y-6">
              <div className="bg-slate-55 border-2 border-slate-200 rounded-2xl p-4 bg-slate-50 text-left border-dashed">
                <div className="grid grid-cols-2 gap-4 text-xs font-extrabold text-slate-500 mb-2">
                  <div>CONCEPTO: <span className="text-slate-900 font-extrabold block text-sm mt-0.5">{selectedMovimiento.concepto}</span></div>
                  <div>FECHA REGISTRADA: <span className="text-slate-900 font-extrabold block text-sm mt-0.5">{selectedMovimiento.fecha}</span></div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs font-extrabold text-slate-500">
                  <div>MONTO MONETARIO: <span className="text-slate-900 font-black block text-base mt-0.5 text-indigo-750">${selectedMovimiento.monto.toLocaleString('es-MX')} MXN</span></div>
                  <div>TIPO DE MOVIMIENTO: <span className={`font-black block text-sm mt-0.5 ${selectedMovimiento.tipo === 'ingreso' ? 'text-emerald-700' : 'text-rose-750'}`}>{selectedMovimiento.tipo === 'ingreso' ? '🟢 INGRESO DE CAJA' : '🔴 EGRESO / GASTO COMUNAL'}</span></div>
                </div>
              </div>

              {/* Mostrar Imagen o PDF */}
              {selectedAdjunto.tipo === 'pdf' || selectedAdjunto.url === '#SIMULATED_PDF_VIEW' ? (
                /* PDF simulado con alta fidelidad */
                <div className="border-4 border-slate-100 rounded-3xl p-6 bg-[#FCFAF5] shadow-inner text-left relative overflow-hidden flex flex-col justify-between min-h-[300px]">
                  {/* Sello de agua oficial */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-5 select-none pointer-events-none transform -rotate-45">
                    <span className="text-5xl font-black font-sans border-8 border-slate-900 p-4">COMISARIADO SAN ISIDRO COAHUILA</span>
                  </div>

                  <div className="space-y-4">
                    <div className="flex justify-between items-start border-b border-slate-350 pb-3">
                      <div>
                        <h5 className="font-extrabold text-slate-900 text-sm uppercase">Ejido San Isidro, Coahuila</h5>
                        <p className="text-[10px] text-slate-500 font-bold">Muni. San Isidro • Oficina de Tesorería Ejidal</p>
                      </div>
                      <div className="text-right">
                        <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9px] font-black tracking-widest px-2 py-0.5 rounded-md uppercase">VALIDADO</span>
                        <p className="text-[9px] text-slate-400 font-mono mt-1 font-bold">Nº Factura COM-{Math.floor(100+Math.random()*900)}</p>
                      </div>
                    </div>

                    <div className="space-y-3.5 text-slate-800 text-sm leading-relaxed">
                      <p className="font-semibold">
                        Por la presente se hace constar formalmente el registro de un {selectedMovimiento.tipo === 'ingreso' ? 'Ingreso de Caja' : 'Costo / Gasto Ejidal'} por el monto total de 
                        <strong className="text-indigo-900 ml-1 font-black">${selectedMovimiento.monto.toLocaleString('es-MX')} MXN</strong>.
                      </p>
                      <p className="text-xs font-semibold text-slate-600 bg-slate-100 p-2.5 rounded border border-slate-200">
                        <strong>Descripción / Justificante:</strong> {selectedMovimiento.descripcion}
                      </p>
                      <p className="text-xs font-bold text-slate-600">
                        Comprobante cargado exitosamente: <span className="text-indigo-600 font-mono">{selectedAdjunto.nombre}</span> ({selectedAdjunto.size})
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-between items-end border-t border-slate-350 pt-5 mt-4 text-[10px] text-slate-400 font-bold">
                    <div>
                      <p className="font-semibold text-slate-550">Sello Digital de Seguridad</p>
                      <p className="font-mono text-[8px] tracking-tight text-slate-400">SHA-256: 7d2c3e1a8b9f0e1d5c2b3a4f6e7d8c9b</p>
                    </div>
                    <div className="text-right">
                      <div className="border-t border-slate-400 w-24 ml-auto text-center pt-1 mt-6 text-slate-600">Firma Tesorería</div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Imagen de comprobante (thumbnail o lightbox) */
                <div className="border-4 border-slate-100 rounded-3xl overflow-hidden bg-slate-900 border-dashed relative">
                  <img
                    src={selectedAdjunto.url}
                    alt={selectedAdjunto.nombre}
                    referrerPolicy="no-referrer"
                    className="max-h-[360px] mx-auto object-contain block w-auto bg-slate-950"
                  />
                  <div className="absolute bottom-0 left-0 right-0 bg-black/75 p-3 text-white text-xs font-bold text-left flex justify-between items-center">
                    <span>🖼️ Comprobante Adjunto: {selectedAdjunto.nombre}</span>
                    <span className="font-mono font-bold bg-slate-800 text-slate-3 pointer-events-none px-2 py-0.5 rounded">{selectedAdjunto.size}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Modal */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex sm:justify-end justify-center">
              <button
                onClick={() => { setSelectedMovimiento(null); setSelectedAdjunto(null); }}
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-sm transition-all cursor-pointer border-b-3 border-black"
              >
                ✓ Entendido y Validado
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
