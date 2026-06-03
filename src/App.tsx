/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Banknote,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Volume2,
  ShieldAlert,
  Heart,
  Hammer,
  Info,
  Sparkles,
  RefreshCw,
  Star,
  Ban,
  Landmark,
  Search,
  X,
  Lock,
  Unlock,
  Key,
  ShieldAlert as LucideShieldAlert,
  Droplets,
  Award,
  Trash2,
  UserPlus,
  ChevronRight
} from 'lucide-react';
import { EJIDATARIOS_SEEDS, calcularEstadoSemaforo, Ejidatario, Faena, Asamblea, Apoyo, RegistroFinanciero } from './data';
import FinancePanel from './components/FinancePanel';
import { collection, onSnapshot, doc, setDoc, getDocFromServer, getDoc } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType, auth } from './firebase';

export default function App() {
  // Estados de Sesión y Login nuevos (User Intent)
  const [userSession, setUserSession] = useState<'ejidatario' | 'administrador' | null>(null);
  const [loggedEjidatarioId, setLoggedEjidatarioId] = useState<string | null>(null);
  const [busquedaEjidatarioLogin, setBusquedaEjidatarioLogin] = useState('');

  // Estado para controlar el rol seleccionado (mantenido por compatibilidad)
  const [currentRole, setCurrentRole] = useState<'ejidatario' | 'administrador'>('ejidatario');
  const [adminPin, setAdminPin] = useState('');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [pinError, setPinError] = useState('');

  // Firebase Auth State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  // Fuente única de verdad: Lista completa de ejidatarios en estado reactivo. Fallback a seeds iniciales.
  const [ejidatariosList, setEjidatariosList] = useState<Ejidatario[]>(EJIDATARIOS_SEEDS);

  // Estado para la persona seleccionada en el prototipo
  const [selectedId, setSelectedId] = useState<string>('pedro');
  
  // Estado para el buscador de asambleas y faenas
  const [searchQuery, setSearchQuery] = useState('');

  // Derivamos los datos del ejidatario activo a partir del listado dinámico
  const currentEjidatario = ejidatariosList.find(e => e.id === selectedId) || ejidatariosList[0] || EJIDATARIOS_SEEDS[0];
  const faenas = currentEjidatario.faenas || [];
  const asambleas = currentEjidatario.asambleas || [];
  const apoyos = currentEjidatario.apoyos || [];

  // Formulario para registro de nuevos ejidatarios en el sistema
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoGenero, setNuevoGenero] = useState<'M' | 'F'>('M');
  const [nuevoDebeAgua, setNuevoDebeAgua] = useState('0');
  const [nuevoDebeFiesta, setNuevoDebeFiesta] = useState('0');
  const [registroError, setRegistroError] = useState<string | null>(null);
  const [registroExitoso, setRegistroExitoso] = useState<boolean>(false);

  // Controladores de simulación de fecha y facturación de agua automática
  const [fechaSimulada, setFechaSimulada] = useState<Date | null>(null);
  const [estaBuscandoCargos, setEstaBuscandoCargos] = useState(false);
  const [cargoAplicadoExitoso, setCargoAplicadoExitoso] = useState<string | null>(null);

  // Nombres de meses y cálculo de días restantes para cobro
  const getNombreMesSiguiente = (fechaBase: Date) => {
    const meses = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];
    const siguienteMesIndex = (fechaBase.getMonth() + 1) % 12;
    return meses[siguienteMesIndex];
  };

  const getDiasRestantesParaPrimero = (fechaBase: Date) => {
    const anio = fechaBase.getFullYear();
    const mes = fechaBase.getMonth();
    const sigPrimero = new Date(anio, mes + 1, 1);
    const diffTime = sigPrimero.getTime() - fechaBase.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const oyMesNombre = (index: number) => {
    const meses = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];
    return meses[index] || "Mes";
  };

  // Rutina de revisión automatizada de cobro de agua potable ($100 el día 01 de cada mes)
  const revisarCargosAguaMensual = async (actualList: Ejidatario[], targetDate: Date) => {
    if (!actualList || actualList.length === 0) return;
    
    const anio = targetDate.getFullYear();
    const mes = String(targetDate.getMonth() + 1).padStart(2, '0');
    const mesActualStr = `${anio}-${mes}`; // ej: "2026-06"
    
    setEstaBuscandoCargos(true);
    try {
      const configDocRef = doc(db, 'configuracion', 'sistema_agua');
      const configDocSnap = await getDoc(configDocRef);
      
      let yaAsignado = false;
      if (configDocSnap.exists()) {
        const cData = configDocSnap.data();
        if (cData.ultimoMesCargado === mesActualStr) {
          yaAsignado = true;
        }
      }
      
      if (!yaAsignado) {
        console.log(`[Cobro Automático] Aplicando cuota mensual de agua potable ($100) para el ciclo ${mesActualStr}...`);
        
        // Asignación colectiva automática en la base de datos central
        const promesas = actualList.map(async (ej) => {
          const actualDebe = ej.debeAgua || 0;
          const nuevoDebe = actualDebe + 100;
          await setDoc(doc(db, 'ejidatarios', ej.id), {
            ...ej,
            debeAgua: nuevoDebe
          });
        });
        await Promise.all(promesas);
        
        // Guardar estado de facturación para evitar duplicaciones
        await setDoc(configDocRef, {
          id: 'sistema_agua',
          ultimoMesCargado: mesActualStr,
          fechaAplicacion: targetDate.toISOString()
        });
        
        // Publicar aviso urgente en el pizarrón de las asambleas ejidales automáticamente
        const bAvisoId = `av_auto_agua_${anio}_${mes}`;
        const bAviso = {
          id: bAvisoId,
          tipo: 'noticia',
          titulo: `📢 Cuota Mensual de Agua Potable - ${oyMesNombre(targetDate.getMonth())} ${anio}`,
          contenido: `Se hace de su conocimiento que con fecha primero del mes se ha cargado automáticamente la aportación de mantenimiento del pozo por la cantidad de $100 pesos a la cartera vencida de todos los ejidatarios socios. Favor de acudir con el administrador o Tesorería Ejidal para regularizar su estatus.`,
          fecha: targetDate.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }),
          urgente: true,
          autor: 'Comisariado Ejidal',
          timestamp: targetDate.getTime()
        };
        await setDoc(doc(db, 'avisos', bAvisoId), bAviso);
        
        setCargoAplicadoExitoso(mesActualStr);
        setTimeout(() => setCargoAplicadoExitoso(null), 8500);
      }
    } catch (e) {
      console.error("Error al aplicar cobros automáticos de agua:", e);
    } finally {
      setEstaBuscandoCargos(false);
    }
  };

  // Forzar cobro de agua inmediato (Módulo administrativo)
  const forzarCargoCobroMensual_100 = async () => {
    setEstaBuscandoCargos(true);
    try {
      const promesas = ejidatariosList.map(async (ej) => {
        const actualDebe = ej.debeAgua || 0;
        const nuevoDebe = actualDebe + 100;
        await setDoc(doc(db, 'ejidatarios', ej.id), {
          ...ej,
          debeAgua: nuevoDebe
        });
      });
      await Promise.all(promesas);
      
      const hoy = fechaSimulada || new Date();
      const nId = `av_manual_agua_${Date.now()}`;
      const mAviso = {
        id: nId,
        tipo: 'noticia',
        titulo: `📢 Aplicación Extraordinaria de Cuota de Agua Potable ($100)`,
        contenido: `Mesa Directiva ha aplicado un cargo general de mantenimiento preventivo de mangueras y tuberías de $100 pesos a toda la cartera vecinal de fomento al agua potable.`,
        fecha: hoy.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }),
        urgente: true,
        autor: 'Comisariado Ejidal',
        timestamp: hoy.getTime()
      };
      await setDoc(doc(db, 'avisos', nId), mAviso);
      
      setCargoAplicadoExitoso("manual_" + Date.now());
      setTimeout(() => setCargoAplicadoExitoso(null), 8500);
    } catch (e) {
      console.error("Error al aplicar cobro extraordinario:", e);
    } finally {
      setEstaBuscandoCargos(false);
    }
  };


  // Sistema de Avisos de la Mesa Directiva (User Intent). Fallback a default inicial local.
  const [avisos, setAvisos] = useState<any[]>([]);

  // Formulario para publicación de nuevo aviso (Admin)
  const [nuevoAvisoTitulo, setNuevoAvisoTitulo] = useState('');
  const [nuevoAvisoContenido, setNuevoAvisoContenido] = useState('');
  const [nuevoAvisoTipo, setNuevoAvisoTipo] = useState<'asamblea' | 'faena' | 'noticia'>('noticia');
  const [nuevoAvisoUrgente, setNuevoAvisoUrgente] = useState(false);

  // Toma de Lista / Pase de lista general ejidal (User Intent)
  const [selectedAsambleaParaLista, setSelectedAsambleaParaLista] = useState('Asamblea de Reparto Ejidal de Aguas');
  const [nuevaAsambleaTipo, setNuevaAsambleaTipo] = useState('');
  const [nuevaAsambleaFecha, setNuevaAsambleaFecha] = useState('');

  // Google Sign-In helper methods
  const handleGoogleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Error signing in with Google:", error);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setFirebaseUser(null);
      setUserSession(null);
      setLoggedEjidatarioId('');
      setCurrentRole('ejidatario');
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };



  // 1. Connection check, Auth listener, and real-time database sync
  useEffect(() => {
    // 1a. Listen to Auth State changes
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });

    // 1b. Test Connection
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    // 1c. Live stream and autoseed of Ejidatarios
    const refEjidatarios = collection(db, 'ejidatarios');
    const unsubEjidatarios = onSnapshot(refEjidatarios, (snapshot) => {
      if (snapshot.empty) {
        // Run seed population to Firebase
        EJIDATARIOS_SEEDS.forEach(async (ej) => {
          try {
            await setDoc(doc(db, 'ejidatarios', ej.id), ej);
          } catch (e) {
            handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${ej.id}`);
          }
        });
      } else {
        const list: Ejidatario[] = [];
        snapshot.forEach((doc) => {
          const data = doc.data() as Ejidatario;
          if (data && data.nombre) {
            data.nombre = data.nombre.replace(/^(Don|Doña|don|doña)\s+/i, '');
          }
          list.push(data);
        });
        setEjidatariosList(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'ejidatarios');
    });

    // 1d. Live stream and autoseed of Avisos
    const getAvisoTimestamp = (av: any) => {
      if (typeof av.timestamp === 'number') return av.timestamp;
      if (av.id && av.id.startsWith('av_auto_agua_')) {
        const parts = av.id.split('_');
        if (parts.length >= 5) {
          const year = parseInt(parts[3]);
          const month = parseInt(parts[4]);
          if (!isNaN(year) && !isNaN(month)) {
            return new Date(year, month - 1, 1).getTime();
          }
        }
      }
      if (av.id && av.id.startsWith('av_manual_agua_')) {
        const tsStr = av.id.replace('av_manual_agua_', '');
        const ts = parseInt(tsStr);
        if (!isNaN(ts)) return ts;
      }
      if (av.id && av.id.startsWith('av_') && av.id !== 'av1' && av.id !== 'av2' && av.id !== 'av3') {
        const tsStr = av.id.replace('av_', '');
        const ts = parseInt(tsStr);
        if (!isNaN(ts)) return ts;
      }
      if (av.id === 'av1') return new Date(2026, 4, 20).getTime();
      if (av.id === 'av2') return new Date(2026, 4, 18).getTime();
      if (av.id === 'av3') return new Date(2026, 4, 15).getTime();
      
      if (av.fecha) {
        const mesesEng: Record<string, number> = {
          enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5,
          julio: 6, agosto: 7, septiembre: 8, octubre: 9, noviembre: 10, diciembre: 11
        };
        const cleaned = av.fecha.toLowerCase().replace(/de/g, '').replace(/,/g, '').replace(/\s+/g, ' ').trim();
        const parts = cleaned.split(' ');
        if (parts.length === 3) {
          const dia = parseInt(parts[0]);
          const mesNombre = parts[1];
          const anio = parseInt(parts[2]);
          const mesIndex = mesesEng[mesNombre] !== undefined ? mesesEng[mesNombre] : 4;
          if (!isNaN(dia) && !isNaN(anio)) {
            return new Date(anio, mesIndex, dia).getTime();
          }
        }
      }
      return 0;
    };

    const refAvisos = collection(db, 'avisos');
    const unsubAvisos = onSnapshot(refAvisos, (snapshot) => {
      if (snapshot.empty) {
        // Seed default notices
        const initialAvisos = [
          {
            id: "av1",
            tipo: "asamblea",
            titulo: "Convocatoria a Asamblea General Ordinaria",
            contenido: "Se cita a todo el ejido este sábado a las 10:00 AM en el salón comunal. El punto central será acordar la distribución de turnos en las compuertas de agua del riego del temporal de verano y revisar el estado del fondo público comunitario.",
            fecha: "20 de Mayo, 2026",
            urgente: true,
            autor: "Comisariado Ejidal",
            timestamp: new Date(2026, 4, 20).getTime()
          },
          {
            id: "av2",
            tipo: "faena",
            titulo: "Trabajo Comunitario: Conducción de la Acequia Mayor",
            contenido: "Buenas tardes compañeros. El próximo domingo a las 7:00 AM realizaremos la faena de remoción de fango y limpieza general del camino principal. Recuerden asistir con pala y rastrillo. Quienes asistan mantendrán su semáforo de apoyos verde y libre de multas.",
            fecha: "18 de Mayo, 2026",
            urgente: false,
            autor: "Comisión de Caminos y Aguas",
            timestamp: new Date(2026, 4, 18).getTime()
          },
          {
            id: "av3",
            tipo: "noticia",
            titulo: "Entrega Autorizada del Fertilizante Estatal de Siembra",
            contenido: "Estimados ejidatarios, se confirma que el lote de fertilizantes gratis del bienestar ya está en las bodegas centrales del ejido. La entrega inicia este lunes de 8 AM a 2 PM. Recuerden que para recoger es indispensable presentar su Semáforo Verde (estar al corriente) sin multas pendientes.",
            fecha: "15 de Mayo, 2026",
            urgente: false,
            autor: "Tesorería Ejidal",
            timestamp: new Date(2026, 4, 15).getTime()
          }
        ];
        initialAvisos.forEach(async (av) => {
          try {
            await setDoc(doc(db, 'avisos', av.id), av);
          } catch (e) {
            handleFirestoreError(e, OperationType.WRITE, `avisos/${av.id}`);
          }
        });
      } else {
        const list: any[] = [];
        snapshot.forEach((doc) => {
          list.push(doc.data());
        });
        // Sort from most recent to oldest
        list.sort((a, b) => getAvisoTimestamp(b) - getAvisoTimestamp(a));
        setAvisos(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'avisos');
    });

    return () => {
      unsubAuth();
      unsubEjidatarios();
      unsubAvisos();
    };
  }, []);

  // Efecto que revisa y aplica la cuota de agua potable automáticamente en la base central si es 01 del mes (o simulación)
  useEffect(() => {
    if (ejidatariosList.length > 0) {
      revisarCargosAguaMensual(ejidatariosList, fechaSimulada || new Date());
    }
  }, [ejidatariosList.length, fechaSimulada]);

  const todasLasAsambleasConvocadas = Array.from(new Set(
    ejidatariosList.flatMap(ej => (ej.asambleas || []).map(a => a.tipo))
  ));

  const handleAgregarAviso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoAvisoTitulo.trim() || !nuevoAvisoContenido.trim()) return;
    const nuevoId = "av_" + Date.now();
    const nuevoAviso = {
      id: nuevoId,
      tipo: nuevoAvisoTipo,
      titulo: nuevoAvisoTitulo.trim(),
      contenido: nuevoAvisoContenido.trim(),
      fecha: new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }),
      urgente: nuevoAvisoUrgente,
      autor: "Comisariado Ejidal",
      timestamp: Date.now()
    };
    try {
      await setDoc(doc(db, 'avisos', nuevoId), nuevoAviso);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `avisos/${nuevoId}`);
    }
    setNuevoAvisoTitulo('');
    setNuevoAvisoContenido('');
    setNuevoAvisoTipo('noticia');
    setNuevoAvisoUrgente(false);
  };

  const handleAsignarNuevaAsambleaGral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaAsambleaTipo.trim() || !nuevaAsambleaFecha.trim()) return;
    const asambleaTipo = nuevaAsambleaTipo.trim();
    const asambleaFecha = nuevaAsambleaFecha.trim();

    const updatePromises = ejidatariosList.map(async (ej) => {
      const existe = (ej.asambleas || []).some(a => a.tipo.toLowerCase() === asambleaTipo.toLowerCase());
      if (existe) return;
      const nuevaAs: Asamblea = {
        id: "as_gral_" + Date.now() + "_" + ej.id.slice(-4),
        tipo: asambleaTipo,
        fecha: asambleaFecha,
        asistio: true, // Por defecto presente
        multa: 0
      };
      const updatedAsambleas = [...(ej.asambleas || []), nuevaAs];
      try {
        await setDoc(doc(db, 'ejidatarios', ej.id), { ...ej, asambleas: updatedAsambleas });
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${ej.id}`);
      }
    });

    await Promise.all(updatePromises);
    setSelectedAsambleaParaLista(asambleaTipo);
    setNuevaAsambleaTipo('');
    setNuevaAsambleaFecha('');
  };

  const setAsistenciaAsambleaGral = async (asambleaTipo: string, ejidatarioId: string, asistio: boolean) => {
    const ej = ejidatariosList.find(e => e.id === ejidatarioId);
    if (!ej) return;

    const updated = (ej.asambleas || []).map(a => {
      if (a.tipo === asambleaTipo) {
        return {
          ...a,
          asistio: asistio,
          multa: asistio ? 0 : 200
        };
      }
      return a;
    });

    try {
      await setDoc(doc(db, 'ejidatarios', ejidatarioId), { ...ej, asambleas: updated });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${ejidatarioId}`);
    }
  };

  // Adaptadores funcionales para mantener compatibilidad absoluta con llamados de simulación y botones en Vista Ejidatario
  const setFaenas = async (val: Faena[] | ((prev: Faena[]) => Faena[])) => {
    if (currentRole !== 'administrador') {
      console.warn("Intento de modificación de faenas denegado para rol 'ejidatario'");
      return;
    }
    const ej = ejidatariosList.find(e => e.id === selectedId);
    if (!ej) return;
    const nextFaenas = typeof val === 'function' ? val(ej.faenas || []) : val;
    try {
      await setDoc(doc(db, 'ejidatarios', selectedId), { ...ej, faenas: nextFaenas });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${selectedId}`);
    }
  };

  const setAsambleas = async (val: Asamblea[] | ((prev: Asamblea[]) => Asamblea[])) => {
    if (currentRole !== 'administrador') {
      console.warn("Intento de modificación de asambleas denegado para rol 'ejidatario'");
      return;
    }
    const ej = ejidatariosList.find(e => e.id === selectedId);
    if (!ej) return;
    const nextAsambleas = typeof val === 'function' ? val(ej.asambleas || []) : val;
    try {
      await setDoc(doc(db, 'ejidatarios', selectedId), { ...ej, asambleas: nextAsambleas });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${selectedId}`);
    }
  };

  const setApoyos = async (val: Apoyo[] | ((prev: Apoyo[]) => Apoyo[])) => {
    const ej = ejidatariosList.find(e => e.id === selectedId);
    if (!ej) return;
    const nextApoyos = typeof val === 'function' ? val(ej.apoyos || []) : val;
    try {
      await setDoc(doc(db, 'ejidatarios', selectedId), { ...ej, apoyos: nextApoyos });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${selectedId}`);
    }
  };

  // Método de registro de un nuevo ejidatario
  const handleAddEjidatario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoNombre.trim()) return;

    setRegistroError(null);
    setRegistroExitoso(false);

    const extraId = 'ej_' + Date.now();
    const nuevo: Ejidatario = {
      id: extraId,
      nombre: nuevoNombre.trim(),
      genero: nuevoGenero,
      ejido: "Ejido San Isidro, Coahuila",
      faenas: [
        { id: "f1_" + extraId, actividad: "Limpieza del canal de riego principal", fecha: "10 de Mayo, 2026", cumplio: true, multa: 0 },
        { id: "f2_" + extraId, actividad: "Deshierbe del camino real al panteón", fecha: "25 de Abril, 2026", cumplio: true, multa: 0 }
      ],
      asambleas: [
        { id: "a1_" + extraId, tipo: "Asamblea de Reparto Ejidal de Aguas", fecha: "15 de Mayo, 2026", asistio: true, multa: 0 }
      ],
      apoyos: [
        { id: "ap1_" + extraId, nombre: "Bono Semestral de Bienestar / Procampo", descripcion: "Ayuda financiera para siembra de temporal.", estado: "listo", instrucciones: "Pasa directamente por tu fajo monetario con la Tesorera María en la oficina principal." }
      ],
      debeAgua: parseFloat(nuevoDebeAgua) || 0,
      debeFiesta: parseFloat(nuevoDebeFiesta) || 0
    };

    try {
      await setDoc(doc(db, 'ejidatarios', extraId), nuevo);
      setSelectedId(extraId);
      setRegistroExitoso(true);
      
      // Limpiar formulario solo tras inserción exitosa documentada en servidor
      setNuevoNombre('');
      setNuevoGenero('M');
      setNuevoDebeAgua('0');
      setNuevoDebeFiesta('0');

      // Desvanecer notificación de éxito automáticamente tras unos segundos
      setTimeout(() => {
        setRegistroExitoso(false);
      }, 5000);
    } catch (err: any) {
      console.error("Error at handleAddEjidatario:", err);
      // Extraemos el mensaje legible o de FirebaseError
      const errMsg = err instanceof Error ? err.message : String(err);
      setRegistroError(`No se pudo registrar en la base de datos central: ${errMsg}`);
    }
  };

  // Método de abono o saldar deudas específicos desde el panel agrupado
  const liquidarDeudaConcepto = async (ejidatarioId: string, concepto: 'agua' | 'fiesta' | 'multas') => {
    const ej = ejidatariosList.find(e => e.id === ejidatarioId);
    if (!ej) return;

    let payload: Partial<Ejidatario> = {};
    let montoCobrado = 0;
    let categoria = '';
    let conceptoFinanciero = '';

    if (concepto === 'agua') {
      montoCobrado = ej.debeAgua || 0;
      payload = { debeAgua: 0 };
      categoria = 'Servicio de Riego';
      conceptoFinanciero = `Cobro de cuota de agua - ${ej.nombre}`;
    } else if (concepto === 'fiesta') {
      montoCobrado = ej.debeFiesta || 0;
      payload = { debeFiesta: 0 };
      categoria = 'Fiesta Comunitaria';
      conceptoFinanciero = `Cobro de fiesta patronal - ${ej.nombre}`;
    } else if (concepto === 'multas') {
      const multasFaenas = (ej.faenas || []).reduce((sum, f) => sum + (!f.cumplio ? (f.multa || 150) : 0), 0);
      const multasAsambleas = (ej.asambleas || []).reduce((sum, a) => sum + (!a.asistio ? (a.multa || 200) : 0), 0);
      montoCobrado = multasFaenas + multasAsambleas;
      payload = {
        faenas: (ej.faenas || []).map(f => ({ ...f, cumplio: true, multa: 0 })),
        asambleas: (ej.asambleas || []).map(a => ({ ...a, asistio: true, multa: 0 }))
      };
      categoria = 'Multas y Sanciones';
      conceptoFinanciero = `Cobro de multas de faenas/asambleas - ${ej.nombre}`;
    }

    try {
      // 1. Actualizar el estado de deudas del ejidatario en Firestore
      await setDoc(doc(db, 'ejidatarios', ejidatarioId), { ...ej, ...payload });

      // 2. Registrar el ingreso financiero correspondiente en Firestore si el monto es positivo
      if (montoCobrado > 0) {
        const docId = `mov-auto-${Date.now()}`;
        const hoy = new Date();
        const anio = hoy.getFullYear();
        const mes = String(hoy.getMonth() + 1).padStart(2, '0');
        const dia = String(hoy.getDate()).padStart(2, '0');
        const fechaStr = `${anio}-${mes}-${dia}`;

        const nuevoRegistro: RegistroFinanciero = {
          id: docId,
          tipo: 'ingreso',
          concepto: conceptoFinanciero,
          monto: montoCobrado,
          fecha: fechaStr,
          categoria: categoria,
          descripcion: `Ingreso generado de forma automática al cobrar y saldar el concepto de "${concepto}" para el ejidatario ${ej.nombre}.`,
          adjuntos: []
        };
        await setDoc(doc(db, 'registrosFinancieros', docId), nuevoRegistro);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${ejidatarioId}`);
    }
  };

  // Estado para controlar la lectura de voz alta (Accesibilidad)
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Al desmontar o cambiar de persona, detenemos la voz
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [selectedId]);

  // Cálculo en línea del semáforo basado en las faenas y asambleas actuales
  const { color, mensaje, recomendacion, totalMultas, faltasFaenas, faltasAsambleas } = calcularEstadoSemaforo(faenas, asambleas);

  // Cálculos dinámicos a nivel ejido para el panel de Cartera Vencida y Adeudos Colectivos
  const totalAguaGral = ejidatariosList.reduce((sum, ej) => sum + (ej.debeAgua || 0), 0);
  const totalFiestaGral = ejidatariosList.reduce((sum, ej) => sum + (ej.debeFiesta || 0), 0);

  const listadoDeudoresMultas = ejidatariosList
    .map(ej => {
      const { totalMultas } = calcularEstadoSemaforo(ej.faenas || [], ej.asambleas || []);
      return {
        id: ej.id,
        nombre: ej.nombre,
        multa: totalMultas
      };
    })
    .filter(item => item.multa > 0);

  // Filtrado de asambleas por término de búsqueda (fecha o tipo)
  const filteredAsambleas = asambleas.filter(item => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase().trim();
    return item.tipo.toLowerCase().includes(query) || item.fecha.toLowerCase().includes(query);
  });

  // Filtrado de faenas por término de búsqueda (fecha o actividad)
  const filteredFaenas = faenas.filter(item => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase().trim();
    return item.actividad.toLowerCase().includes(query) || item.fecha.toLowerCase().includes(query);
  });

  // Alternamos si asistió o no a una asamblea
  const toggleAsamblea = async (id: string) => {
    if (currentRole !== 'administrador') return;
    const updated = asambleas.map(a => {
      if (a.id === id) {
        const asistioNuevo = !a.asistio;
        return {
          ...a,
          asistio: asistioNuevo,
          multa: asistioNuevo ? 0 : 200 // Multa estándar por faltar a asambleas
        };
      }
      return a;
    });
    await setAsambleas(updated);
  };

  // Alternamos si cumplió o no con una faena
  const toggleFaena = async (id: string) => {
    if (currentRole !== 'administrador') return;
    const updated = faenas.map(f => {
      if (f.id === id) {
        const cumplioNuevo = !f.cumplio;
        return {
          ...f,
          cumplio: cumplioNuevo,
          multa: cumplioNuevo ? 0 : 150 // Multa estándar por faenas de limpieza
        };
      }
      return f;
    });
    await setFaenas(updated);
  };

  // Reiniciar datos del perfil actual a los iniciales del Semillero
  const reiniciarPerfil = async () => {
    const seed = EJIDATARIOS_SEEDS.find(e => e.id === selectedId);
    if (seed) {
      try {
        await setDoc(doc(db, 'ejidatarios', selectedId), seed);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `ejidatarios/${selectedId}`);
      }
    }
  };

  // Narración en voz alta con tono pausado y respetuoso
  const activarNarrador = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      
      if (isSpeaking) {
        setIsSpeaking(false);
        return;
      }

      const saludoText = `${currentEjidatario.genero === 'F' ? 'Bienvenida' : 'Bienvenido'}, ${currentEjidatario.nombre}.`;
      
      let colorLetra = '';
      if (color === 'verde') {
        colorLetra = 'Su semáforo está en COLOR VERDE. Felicidades, usted está completamente al corriente con sus obligaciones comunitarias. No tiene multas pendientes y tiene acceso completo a cobrar todos sus apoyos de forma normal.';
      } else if (color === 'amarillo') {
        colorLetra = 'Su semáforo está en COLOR AMARILLO de atención. Tiene un aviso pendiente por resolver. Necesita justificar o ponerse al día con una faena o reunión para evitar multas mayores y no poner en riesgo sus apoyos.';
      } else {
        colorLetra = `Su semáforo está en COLOR ROJO de suspensión. Su situación está temporalmente retenida porque tiene un total de ${totalMultas} pesos de multas acumuladas debido a faltas recientes en asambleas o faenas comunitarias. Le recomendamos acudir urgentemente con el comisariado o el tesorero para regularizar sus adeudos con trabajo o abono.`;
      }

      const faenasDetalle = `En sus trabajos comunitarios, usted ha cumplido con ${faenas.filter(f => f.cumplio).length} de un total de ${faenas.length} faenas de limpieza recientes.`;
      const asambleasDetalle = `Y de las asambleas ejidales, asistió a ${asambleas.filter(a => a.asistio).length} de ${asambleas.length} reuniones de la comunidad.`;
      
      const textoCompleto = `${saludoText} ${colorLetra} ${faenasDetalle} ${asambleasDetalle} Presione nuevamente el botón del parlante si desea pausar esta lectura.`;

      const utterance = new SpeechSynthesisUtterance(textoCompleto);
      utterance.lang = 'es-MX';
      utterance.rate = 0.85; // Voz más pausada y comprensible
      utterance.pitch = 1.0;
      
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] text-[#1A1A1A] font-sans selection:bg-indigo-100 flex flex-col pb-24 antialiased">
      {/* SECCIÓN EXCLUSIVA PARA EL CONTROL DE ROL Y LOGIN (Fija arriba) */}
      <div className="bg-slate-950 border-b-2 border-slate-900 py-2 sm:py-3.5 px-3 sm:px-4 sticky top-0 z-50 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-3 w-3 rounded-full bg-indigo-500 animate-pulse shrink-0"></span>
            <p className="text-xs font-black text-slate-300 font-mono tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              SISTEMA INTEGRAL DE TRANSPARENCIA Y CONTROL EJIDAL
            </p>
          </div>

          <div className="text-right text-xs text-slate-400 font-mono flex flex-wrap items-center gap-3 justify-end">
            {/* Google Firebase Auth Sync Indicator */}
            {firebaseUser ? (
              <span className="bg-slate-900 text-slate-300 border border-slate-800 px-3 py-1.5 rounded-xl text-[10px] font-bold flex items-center gap-1.5 transition-colors">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span>Firebase Admin: <strong className="text-white">{firebaseUser.displayName || firebaseUser.email}</strong></span>
                <button onClick={handleSignOut} className="text-rose-400 hover:text-rose-350 font-black hover:underline ml-1 cursor-pointer">Salir</button>
              </span>
            ) : (
              <button onClick={handleGoogleSignIn} className="bg-indigo-950/40 hover:bg-indigo-900/40 border-2 border-indigo-950 text-indigo-300 hover:text-indigo-200 font-extrabold text-[10px] px-3 py-1.5 rounded-xl cursor-pointer transition-all flex items-center gap-1 shrink-0">
                🔒 Google Login (Firebase Auth)
              </button>
            )}

            {userSession ? (
              <div className="flex items-center gap-4">
                <span className="text-slate-200 font-extrabold">
                  {userSession === 'ejidatario' ? `👤 Sesión: ${currentEjidatario.nombre}` : `👑 Mesa Directiva`}
                </span>
                <button
                  onClick={() => {
                    setUserSession(null);
                    setLoggedEjidatarioId(null);
                    setIsAdminAuthenticated(false);
                    setAdminPin('');
                  }}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs cursor-pointer transition-all border-b-2 border-rose-800"
                >
                  🚪 Cerrar Sesión del Portal
                </button>
              </div>
            ) : (
              <span className="text-emerald-400 font-emerald-500 font-bold flex items-center gap-1.5 font-mono text-[10px]">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                SELECCIONA TU ACCESO EJIDAL ABAJO
              </span>
            )}
          </div>
        </div>
      </div>

      {userSession === null ? (
        /* PORTAL DE ACCESO / LOGIN (User Intent) */
        <div className="flex-grow flex-1 flex flex-col justify-center items-center py-6 sm:py-12 px-4 max-w-7xl mx-auto w-full">
          
          <div className="text-center mb-8 sm:mb-10 mt-3 sm:mt-6 px-1">
            <div className="inline-flex bg-indigo-50 border border-indigo-150 p-4 rounded-3xl mb-4 text-indigo-600 shadow-sm">
              <Landmark className="w-12 h-12" />
            </div>
            <p className="text-indigo-650 font-black tracking-widest uppercase text-xs">Mesa Directiva de San Isidro, Coahuila</p>
            <h1 className="text-2xl sm:text-3xl md:text-5xl font-black text-slate-900 tracking-tight leading-tight mt-1.5">
              Portal De Transparencia Ejidal
            </h1>
            <p className="text-slate-500 font-semibold text-xs sm:text-sm md:text-base max-w-2xl mx-auto mt-2">
              Bienvenido al sistema digital de rendición de cuentas. Selecciona tu perfil ejidal de la lista o accede como directivo de debates con tu clave PIN.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full items-start">
            
            {/* COLUMNA EJIDATARIOS */}
            <div className="lg:col-span-7 bg-white border-2 border-slate-200 rounded-2xl sm:rounded-[32px] p-4 sm:p-6 md:p-8 shadow-sm text-left">
              <div className="flex items-center gap-3 mb-5 border-b border-slate-150 pb-4">
                <span className="text-2xl">👴👵</span>
                <div>
                  <h3 className="text-xl font-black text-slate-850">Acceso Rápido para Ejidatarios</h3>
                  <p className="text-xs text-slate-500 font-bold uppercase tracking-wider font-mono">SOCIOS Y SOCIAS DEL PADRÓN EJIDAL</p>
                </div>
              </div>

              <p className="text-slate-600 text-sm font-semibold mb-5 leading-relaxed">
                Busca tu nombre en la lista o escribe en el filtro rápido para acceder en un solo clic. Podrás ver los comunicados oficiales, historial de trabajos y tu semáforo de apoyos.
              </p>

              {/* BARRA BUSQUEDA */}
              <div className="relative mb-5">
                <input
                  type="text"
                  placeholder="🔍 Escribe tu nombre para buscar..."
                  value={busquedaEjidatarioLogin}
                  onChange={(e) => setBusquedaEjidatarioLogin(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-indigo-500 text-sm"
                />
                
                {busquedaEjidatarioLogin && (
                  <button 
                    onClick={() => setBusquedaEjidatarioLogin('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-black text-xs shrink-0 cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* LISTA GRID DE SOCIOS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[380px] overflow-y-auto pr-1">
                {ejidatariosList.filter(ej => 
                  ej.nombre.toLowerCase().includes(busquedaEjidatarioLogin.toLowerCase().trim())
                ).length > 0 ? (
                  ejidatariosList.filter(ej => 
                    ej.nombre.toLowerCase().includes(busquedaEjidatarioLogin.toLowerCase().trim())
                  ).map(ej => {
                    const statusVal = calcularEstadoSemaforo(ej.faenas || [], ej.asambleas || []);
                    return (
                      <button
                        key={"login_" + ej.id}
                        onClick={() => {
                          setSelectedId(ej.id);
                          setLoggedEjidatarioId(ej.id);
                          setUserSession('ejidatario');
                          setCurrentRole('ejidatario');
                        }}
                        className="p-4 bg-slate-50 hover:bg-indigo-50/50 border-2 border-slate-200 hover:border-indigo-300 rounded-2xl flex items-center justify-between text-left transition-all group shrink-0 select-none cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-3xl shrink-0 group-hover:scale-110 transition-transform">
                            {ej.genero === 'F' ? '👵' : '👴'}
                          </span>
                          <div>
                            <p className="font-extrabold text-sm text-slate-900 leading-tight">{ej.nombre}</p>
                            <p className="text-[10px] text-slate-400 font-black uppercase mt-0.5">{ej.ejido.split(",")[0]}</p>
                          </div>
                        </div>

                        {/* Semáforo visual insignia */}
                        <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                          statusVal.color === 'verde' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                          statusVal.color === 'amarillo' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                          'bg-rose-50 text-rose-700 border-rose-200'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            statusVal.color === 'verde' ? 'bg-emerald-500' :
                            statusVal.color === 'amarillo' ? 'bg-amber-500' : 'bg-rose-500'
                          }`} />
                          {statusVal.color}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="text-slate-400 font-semibold text-center py-6 col-span-2">No se encontraron ejidatarios con ese nombre.</p>
                )}
              </div>
            </div>

            {/* COLUMNA ADMINISTRADOR */}
            <div className="lg:col-span-5 bg-slate-900 border-2 sm:border-4 border-slate-800 rounded-2xl sm:rounded-[32px] p-4 sm:p-6 md:p-8 shadow-xl text-left text-white flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 mb-5 border-b border-slate-800 pb-4">
                  <span className="text-2xl">🔐</span>
                  <div>
                    <h3 className="text-xl font-black text-white">Mesa Directiva y Comisariado</h3>
                    <p className="text-xs text-amber-400 font-black uppercase tracking-wider font-mono">MÓDULO DE GESTIÓN INTERNA</p>
                  </div>
                </div>

                <p className="text-slate-400 text-sm font-semibold mb-6 leading-relaxed">
                  Ingresa con el PIN oficial de seguridad para el pase de lista de asambleas generales, levantar obras comunitarias, publicar comunicados y auditar el libro financiero de caja.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (adminPin === '1234') {
                      setUserSession('administrador');
                      setCurrentRole('administrador');
                      setIsAdminAuthenticated(true);
                      setPinError('');
                    } else {
                      setPinError('El PIN ingresado es incorrecto. Por favor verifique e inténtelo de nuevo.');
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="text-left">
                    <label htmlFor="input-pin-login" className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 font-mono">CLAVE PIN DE SEGURIDAD</label>
                    <div className="relative">
                      <input
                        type="password"
                        id="input-pin-login"
                        maxLength={4}
                        placeholder="••••"
                        value={adminPin}
                        onChange={(e) => {
                          setAdminPin(e.target.value);
                          setPinError('');
                        }}
                        className="w-full text-center text-3xl font-black text-white bg-slate-950 border-2 border-slate-800 focus:border-amber-500 rounded-xl py-3 tracking-widest focus:outline-none focus:bg-slate-950"
                      />
                      <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
                        <Key className="w-5 h-5 text-slate-500" />
                      </div>
                    </div>
                  </div>

                  {pinError && (
                    <p className="text-xs font-bold text-rose-400 bg-rose-950/40 border border-rose-900 px-3 py-2 rounded-xl text-left">
                      ⚠️ {pinError}
                    </p>
                  )}



                  <button
                    type="submit"
                    className="w-full py-3.5 px-6 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-2xl font-black text-sm shadow-md transition-all cursor-pointer border-b-4 border-amber-850"
                  >
                    Entrar como Administrador 🔓
                  </button>
                </form>
              </div>

              <div className="text-[10px] text-slate-500 font-extrabold uppercase mt-6 border-t border-slate-800 pt-3 font-mono">
                📍 San isidro • Mesa Directiva Comunal 2026
              </div>
            </div>

          </div>
        </div>
      ) : (
        <>
          {/* ENCABEZADO DE LA COMUNIDAD (White Sleek Bordered Header) */}
          <header className="bg-white border-b-2 border-slate-200 py-4 sm:py-6 px-4 md:px-10 shadow-sm" id="encabezado-principal">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                <div className="bg-indigo-50 p-4 rounded-2xl border-2 border-indigo-100 shadow-inner flex items-center justify-center">
                  <Landmark className="w-8 h-8 text-indigo-600" />
                </div>
                <div className="text-center sm:text-left">
                  <p className="text-indigo-600 text-xs font-black tracking-widest uppercase">
                    MESA DIRECTIVA • EJIDO SAN ISIDRO
                  </p>
                  <h1 className="text-3xl md:text-4xl font-extrabold text-slate-850 tracking-tight leading-none mt-1">
                    {currentRole === 'administrador' ? 'Módulo Administrativo' : 'Portal del Ejidatario'}
                  </h1>
                  <p className="text-slate-500 text-sm md:text-base font-semibold mt-1.5">
                    {currentRole === 'administrador' 
                      ? 'Gestión de caja chica, control de ingresos, egresos, comprobantes y auditoría' 
                      : 'Consulta de semáforo de cumplimiento, tareas comunitarias, multas y finanzas en tiempo de cosecha'}
                  </p>
                </div>
              </div>
              
              {/* Perfil o credencial actual */}
              {currentRole === 'ejidatario' ? (
                <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-3.5 w-full md:w-auto min-w-[280px] flex items-center gap-3.5 animate-in fade-in-50">
                  <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center text-2xl shadow-inner border border-indigo-200 shrink-0">
                    {currentEjidatario.genero === 'F' ? '👵' : '👴'}
                  </div>
                  <div className="text-left">
                    <p className="text-indigo-650 text-[10px] font-black tracking-widest uppercase">PERFIL ACTIVO</p>
                    <h2 className="text-lg font-black text-slate-900 leading-tight">{currentEjidatario.nombre}</h2>
                    <span className="text-slate-500 text-xs font-bold block mt-0.5">📍 San Isidro, Coahuila</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2.5 shrink-0 w-full md:w-auto justify-end">
                  <button
                    onClick={() => {
                      setIsAdminAuthenticated(false);
                      setCurrentRole('ejidatario');
                      setAdminPin('');
                    }}
                    className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-sm border-b-2 border-rose-800"
                  >
                    🔒 Cerrar Sesión Admin
                  </button>
                  <button
                    onClick={() => {
                      setCurrentRole('ejidatario');
                    }}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-sm border-b-2 border-indigo-800"
                  >
                    👁️ Vista del Ejidatario
                  </button>
                </div>
              )}
            </div>
          </header>

          {/* CONTENIDO PRINCIPAL: Sleek Grid Layout */}
          <main className="max-w-7xl mx-auto px-4 md:px-10 py-6 sm:py-10 flex-grow w-full">
            {/* Alerta de Cartera Vencida de Agua Potable (10 días antes del día 01 del siguiente mes) */}
            {getDiasRestantesParaPrimero(fechaSimulada || new Date()) <= 10 && (
              <div className="mb-6 bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white p-4 sm:p-5 rounded-2xl shadow-md border-b-4 border-red-700 font-sans relative overflow-hidden animate-in fade-in duration-300">
                <div className="absolute right-0 top-0 translate-x-3 -translate-y-3 opacity-15 rotate-12 shrink-0 select-none">
                  <Droplets className="w-32 h-32 text-white" />
                </div>
                <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 text-left">
                    <span className="text-3xl animate-bounce select-none">💧</span>
                    <div>
                      <h4 className="font-black text-white text-base sm:text-lg leading-tight flex items-center gap-2">
                        ¡Aviso de Regularización de Agua! (Día 01)
                      </h4>
                      <p className="text-amber-50 font-medium text-xs sm:text-sm mt-1 leading-relaxed">
                        Se recuerda a todos los socios que se manejan los pagos de agua potable cada 01 del mes. El próximo periodo vencerá el día 01 de <strong className="text-white underline font-black">{getNombreMesSiguiente(fechaSimulada || new Date())}</strong>, momento en el cual se asignará el cargo automático mensual de $100 pesos a la cartera colectiva. Favor de presentarse hoy con el administrador para regularizar adeudos.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:self-center">
                    <span className="bg-red-800/40 text-rose-100 hover:bg-red-950 px-3 py-1 rounded-lg text-xs font-black tracking-wider uppercase flex items-center gap-1 shrink-0 border border-red-600/30">
                      ⌛ Faltan {getDiasRestantesParaPrimero(fechaSimulada || new Date())} días
                    </span>
                    <span className="bg-white/20 text-white px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider">
                      Automático
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Notificación de Éxito de Facturación Colectiva Automática */}
            {cargoAplicadoExitoso && (
              <div className="mb-6 p-4 bg-emerald-50 border-2 border-emerald-200 text-emerald-950 rounded-2xl flex items-center gap-3 shadow-md text-sm font-bold font-sans animate-in fade-in slide-in-from-top-4 duration-300">
                <span className="text-2xl">⚡</span>
                <div className="text-left">
                  <p className="font-extrabold text-emerald-950 text-base">¡Facturación Colectiva Mensual Aplicada!</p>
                  <p className="text-xs text-emerald-800 font-semibold mt-0.5 uppercase">El cargo mensual recurrente por mantenimiento reglamentario de $100 pesos ha sido añadido de forma colectiva y sincronizado con el servidor de la nube.</p>
                </div>
              </div>
            )}

            {currentRole === 'ejidatario' ? (
          /* ==================== VISTA EJIDATARIO ==================== */
          <div className="space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              
              {/* COLUMNA IZQUIERDA (5 columnas): El Semáforo Físico Realista de Alta Visión */}
              <section className="lg:col-span-5 flex flex-col gap-6" id="seccion-semaforo-central">
                
                {/* Contenedor del Semáforo Físico Sleek */}
                <div className="bg-slate-900 text-white rounded-3xl sm:rounded-[48px] p-4 sm:p-8 border-2 sm:border-4 border-slate-800 shadow-lg flex flex-col items-center">
                  
                  <h2 className="text-slate-400 text-xs sm:text-sm font-black tracking-widest uppercase bg-slate-950/80 px-4 py-1.5 sm:px-5 sm:py-2 rounded-full border border-slate-800 mb-6 sm:mb-8 select-none">
                    ESTADO DE TU SEMÁFORO
                  </h2>

                  {/* CUERPO CENTRAL DEL SEMÁFORO FÍSICO */}
                  <div className="bg-[#1E293B] rounded-[40px] sm:rounded-[60px] p-4 sm:p-[30px] shadow-[inset_0_4px_10px_rgba(0,0,0,0.5),_0_10px_25px_rgba(0,0,0,0.2)] flex flex-col gap-4 sm:gap-6 w-[120px] sm:w-[160px] border-4 sm:border-8 border-[#334155] mx-auto">
                    
                    {/* LUZ ROJA */}
                    <button
                      onClick={() => {
                        if (currentRole !== 'administrador') return;
                        // Acción táctil intuitiva: cambia el estado de faenas y asambleas a falso para forzar rojo
                        setFaenas(faenas.map(f => ({ ...f, cumplio: false, multa: 150 })));
                        setAsambleas(asambleas.map(a => ({ ...a, asistio: false, multa: 200 })));
                      }}
                      disabled={currentRole !== 'administrador'}
                      className={`w-16 h-16 sm:w-24 sm:h-24 rounded-full border-4 sm:border-6 border-black/30 relative transition-all duration-300 ${
                        currentRole === 'administrador' ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        color === 'rojo'
                          ? 'bg-[#dc2626] shadow-[0_0_40px_#ef4444,_inset_0_0_20px_rgba(255,255,255,0.4)]'
                          : 'bg-[#450a0a]'
                      }`}
                      title={currentRole === 'administrador' ? "Presionar para simular semáforo rojo" : `Estado del semáforo: ${color.toUpperCase()}`}
                    >
                      {/* Glossy Overlay (Lens Glint) */}
                      <div className="absolute top-[15%] left-[15%] w-1/4 h-1/4 bg-white/40 rounded-full" />
                    </button>

                    {/* LUZ AMARILLA */}
                    <button
                      onClick={() => {
                        if (currentRole !== 'administrador') return;
                        // Acción táctil intuitiva: genera estado amarillo con una falta
                        setFaenas(faenas.map((f, idx) => idx === 0 ? { ...f, cumplio: false, multa: 150 } : { ...f, cumplio: true, multa: 0 }));
                        setAsambleas(asambleas.map(a => ({ ...a, asistio: true, multa: 0 })));
                      }}
                      disabled={currentRole !== 'administrador'}
                      className={`w-16 h-16 sm:w-24 sm:h-24 rounded-full border-4 sm:border-6 border-black/30 relative transition-all duration-300 ${
                        currentRole === 'administrador' ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        color === 'amarillo'
                          ? 'bg-[#d97706] shadow-[0_0_40px_#f59e0b,_inset_0_0_20px_rgba(255,255,255,0.4)]'
                          : 'bg-[#422006]'
                      }`}
                      title={currentRole === 'administrador' ? "Presionar para simular semáforo amarillo" : `Estado del semáforo: ${color.toUpperCase()}`}
                    >
                      {/* Glossy Overlay (Lens Glint) */}
                      <div className="absolute top-[15%] left-[15%] w-1/4 h-1/4 bg-white/40 rounded-full" />
                    </button>

                    {/* LUZ VERDE */}
                    <button
                      onClick={() => {
                        if (currentRole !== 'administrador') return;
                        // Acción táctil intuitiva: restaura las asistencias de limpieza y reuniones para estar al corriente
                        setFaenas(faenas.map(f => ({ ...f, cumplio: true, multa: 0 })));
                        setAsambleas(asambleas.map(a => ({ ...a, asistio: true, multa: 0 })));
                      }}
                      disabled={currentRole !== 'administrador'}
                      className={`w-16 h-16 sm:w-24 sm:h-24 rounded-full border-4 sm:border-6 border-black/30 relative transition-all duration-300 ${
                        currentRole === 'administrador' ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        color === 'verde'
                          ? 'bg-[#16a34a] shadow-[0_0_40px_#22c55e,_inset_0_0_20px_rgba(255,255,255,0.4)]'
                          : 'bg-[#064e3b]'
                      }`}
                      title={currentRole === 'administrador' ? "Presionar para simular semáforo verde" : `Estado del semáforo: ${color.toUpperCase()}`}
                    >
                      {/* Glossy Overlay (Lens Glint) */}
                      <div className="absolute top-[15%] left-[15%] w-1/4 h-1/4 bg-white/40 rounded-full" />
                    </button>

                  </div>

                  {/* Plaqueta de estatus textual gigante */}
                  <div className="mt-8 text-center w-full bg-slate-950 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-800">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={color}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                      >
                        <div className={`inline-block text-base sm:text-2xl font-black px-4 py-1.5 sm:px-6 sm:py-2 rounded-full border-2 mb-4 uppercase tracking-widest ${
                          color === 'verde' ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500' :
                          color === 'amarillo' ? 'bg-amber-950/80 text-amber-400 border-amber-500' :
                          'bg-rose-950/80 text-rose-400 border-rose-500'
                        }`}>
                          {color === 'verde' && 'V E R D E'}
                          {color === 'amarillo' && 'A M A R I L L O'}
                          {color === 'rojo' && 'R O J O'}
                        </div>

                        <p className="text-lg sm:text-2xl font-extrabold leading-snug">
                          {color === 'verde' && "Estás al corriente de tus tareas ejidales."}
                          {color === 'amarillo' && "¡Atención! Tienes un reporte pendiente."}
                          {color === 'rojo' && "¡Bloqueado de apoyos por multas!"}
                        </p>

                        <p className="text-slate-400 text-xs sm:text-base mt-2 leading-relaxed font-semibold">
                          {color === 'verde' && "Tienes derecho inmediato a todos tus apoyos de siembra y bonos comunitarios."}
                          {color === 'amarillo' && "Ponte al corriente de tu obligación para asegurar que no se detengan tus próximos pagos gubernamentales."}
                          {color === 'rojo' && `Actualmente tienes $${totalMultas} pesos acumulados en multas ejidales pendientes de saldar.`}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                </div>

                {/* BOTÓN FÍSICO GIGANTE PARA AUDIOLECTURA (EXTREMA ACCESIBILIDAD) */}
                <button
                  onClick={activarNarrador}
                  className={`w-full py-3 sm:py-5 px-3 sm:px-6 rounded-2xl sm:rounded-[24px] border-3 sm:border-4 text-base sm:text-xl font-bold flex items-center justify-center gap-3 sm:gap-4 transition-all duration-200 transform active:scale-97 cursor-pointer shadow-md hover:shadow-lg ${
                    isSpeaking
                      ? 'bg-rose-50 hover:bg-rose-100 border-rose-400 text-rose-950'
                      : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-950'
                  }`}
                >
                  <div className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl shrink-0 ${isSpeaking ? 'bg-rose-600 text-white animate-pulse' : 'bg-indigo-600 text-white'}`}>
                    <Volume2 className="w-6 h-6 sm:w-8 sm:h-8" />
                  </div>
                  <div className="text-left leading-tight">
                    <span className="block font-extrabold text-base sm:text-2xl">
                      {isSpeaking ? '❌ Detener lectura ejidal' : '🔊 Escuchar estado en voz alta'}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold opacity-90 block mt-1">
                      La bocina te dictará de forma comprensible tu semáforo de apoyos.
                    </span>
                  </div>
                </button>

                {/* Cuadro de ayuda accesible */}
                <div className="bg-white border-2 border-slate-200 rounded-2xl sm:rounded-[24px] p-4 sm:p-6 shadow-sm text-left">
                  <div className="flex gap-3">
                    <Info className="w-6 h-6 text-indigo-600 shrink-0 mt-0.5" />
                    <div className="text-sm text-slate-700">
                      <p className="font-extrabold text-base text-slate-900 font-sans tracking-tight">📖 Guía del sistema de cumplimiento ejidal:</p>
                      <p className="mt-1 leading-relaxed font-semibold">
                        Un semáforo es un letrero de cumplimiento: Verde significa que puedes retirar tus beneficios sin problema; Amarillo es alerta de una falta reciente de faenas; Rojo significa que debes regularizarte antes de cobrar.
                      </p>
                    </div>
                  </div>
                </div>
                
              </section>

              {/* COLUMNA DERECHA (7 columnas): Listas, tareas y Apoyo Principal del Gobierno */}
              <section className="lg:col-span-7 flex flex-col gap-8" id="seccion-obligaciones-derechos">

                {/* TABLERO DE AVISOS Y COMUNICADOS GENERALES DE LA MESA DIRECTIVA */}
                <div className="bg-white border-2 border-slate-200 rounded-[28px] p-6 md:p-8 shadow-sm text-left">
                  <div className="flex items-center gap-3 mb-5 border-b border-slate-150 pb-4">
                    <div className="bg-indigo-50 p-2.5 rounded-xl text-indigo-600">
                      <Volume2 className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                        📢 Comunicados de la Mesa Directiva
                      </h3>
                      <p className="text-xs font-bold text-indigo-600 tracking-wider">BANDOS, CONVOCATORIAS Y NOTICIAS OFICIALES</p>
                    </div>
                  </div>

                  <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                    {avisos.length > 0 ? (
                      avisos.map((av) => (
                        <div 
                          key={av.id} 
                          className={`p-5 rounded-2xl border-2 transition-all ${
                            av.urgente 
                              ? 'bg-rose-50/70 border-rose-200 shadow-sm' 
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-4 mb-2">
                            <span className={`px-3 py-1 rounded-lg text-[10px] font-black tracking-widest uppercase ${
                              av.tipo === 'asamblea' ? 'bg-indigo-100 text-indigo-755 border border-indigo-200' :
                              av.tipo === 'faena' ? 'bg-orange-100 text-orange-755 border border-orange-200' :
                              'bg-sky-100 text-sky-755 border border-sky-200'
                            }`}>
                              {av.tipo === 'asamblea' ? '🗳️ Asamblea' :
                               av.tipo === 'faena' ? '🛠️ Faena de Trabajo' :
                               '🌾 Noticia Ejidal'}
                            </span>
                            
                            {av.urgente && (
                              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-600 text-white font-black text-[9px] uppercase tracking-wider animate-pulse font-mono">
                                <AlertTriangle className="w-3.5 h-3.5" /> URGENTE
                              </span>
                            )}
                          </div>

                          <h4 className="text-lg font-extrabold text-slate-900 leading-tight mb-1">{av.titulo}</h4>
                          <p className="text-slate-650 text-sm font-semibold leading-relaxed mb-3 whitespace-pre-line">{av.contenido}</p>

                          <div className="flex justify-between items-center text-[11px] text-slate-400 font-bold border-t border-slate-200/50 pt-2.5">
                            <span>✍️ Emitido por: {av.autor || "Mesa Directiva"}</span>
                            <span>📅 {av.fecha}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-slate-500 font-semibold text-center py-6">No hay avisos publicados en este momento.</p>
                    )}
                  </div>
                </div>
                
                {/* COMPLETA ACCESO A DERECHOS / PRÓXIMO APOYO BANNER (Sleek Indigo Card) */}
                <div className="bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-950 text-white rounded-[32px] p-8 shadow-2xl relative overflow-hidden" id="seccion-apoyos">
                  <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="text-left">
                      <h3 className="text-sm font-extrabold opacity-80 uppercase tracking-widest mb-1.5">Próximo Apoyo y Beneficio de Siembra</h3>
                      <p className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3">Fertilizante de Agua y Semillas Semestrales 2026</p>
                      
                      <div className="flex items-center gap-2.5 bg-indigo-950/60 p-3 rounded-2xl inline-flex border border-indigo-800/80 mt-1">
                        {color === 'rojo' ? (
                          <>
                            <span className="w-4.5 h-4.5 rounded-full bg-rose-500 shrink-0 animate-ping" />
                            <span className="text-xl md:text-2xl font-black text-rose-400 uppercase">⚠️ COBRO SUSPENDIDO POR FALTA DE FAENAS</span>
                          </>
                        ) : color === 'amarillo' ? (
                          <>
                            <span className="w-4.5 h-4.5 rounded-full bg-amber-400 shrink-0 animate-pulse" />
                            <span className="text-xl md:text-2xl font-black text-amber-300 uppercase">⏳ RETENIDO TEMPORAL POR FALTA ÚNICA</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="text-emerald-400 w-6 h-6 shrink-0" />
                            <span className="text-xl md:text-2xl font-black text-emerald-400 uppercase">✓ ¡LISTO PARA RECOGER HOY!</span>
                          </>
                        )}
                      </div>

                      <p className="text-indigo-200/90 text-sm md:text-base font-semibold leading-relaxed mt-4">
                        {color === 'verde' && "✅ Mesa Directiva ha aprobado tu orden de entrega. Acude de 8:00 AM a 2:00 PM al Almacén Ejidal Central con tu credencial del ejidatario."}
                        {color === 'amarillo' && "⚠️ Retenido por falta registrada de limpieza de canales. Deberás compensar la falta este domingo o aportar la multa correspondiente para liberar de inmediato."}
                        {color === 'rojo' && "❌ Suspensión por deudas ejidales acumuladas ($700). Acude al local de la asamblea ejidal para saldar los adeudos y desbloquear tu orden de entrega."}
                      </p>
                    </div>

                    {/* Botón táctil físico en 3D para el usuario */}
                    <button
                      onClick={() => {
                        alert(
                          color === 'verde'
                            ? 'Debes acudir al almacén ejidal norte de San Isidro los días laborables de 8 AM a 2 PM con tu credencial de ejidatario.'
                            : 'Tu apoyo está temporalmente retenido. Acude primero con el tesorero de la Mesa Directiva para abonar o compensar con una faena voluntaria este fin de semana.'
                        );
                      }}
                      className="bg-white text-indigo-950 px-8 py-4 rounded-xl font-black text-lg physical-btn cursor-pointer shrink-0 shadow-lg hover:bg-slate-50 border-b-6 border-slate-300 inline-block text-center w-full md:w-auto"
                    >
                      ¿DÓNDE VOY?
                    </button>
                  </div>

                  {/* Decoración de círculos estilizados en fondo del banner */}
                  <div className="absolute right-0 top-0 w-64 h-64 bg-indigo-800 rounded-full -mr-20 -mt-20 opacity-30 blur-2xl pointer-events-none"></div>
                </div>

                {/* BUSCADOR DE ASAMBLEAS Y FAENAS COMPROMETIDOS CON LA TRANSPARENCIA */}
                <div className="bg-white border-2 border-slate-200 rounded-[24px] p-6 shadow-sm text-left" id="seccion-buscador">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-indigo-50 p-2.5 rounded-xl shrink-0">
                        <Search className="w-5 h-5 text-indigo-600" />
                      </div>
                      <div>
                        <h3 className="text-xl font-extrabold text-slate-900 leading-tight">Buscar en Asambleas y Faenas</h3>
                        <p className="text-xs font-bold text-indigo-600 tracking-wider">FILTRO DE HISTORIAL POR FECHA, ACTIVIDAD O TIPO</p>
                      </div>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        id="campo-busqueda-comunidad"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Escribe para buscar... Ej. 'riego', 'mayo', 'canal' o 'reparto'"
                        className="w-full text-base font-semibold text-slate-900 bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl py-3 pl-11 pr-10 focus:outline-none transition-all placeholder:text-slate-400"
                      />
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <Search className="w-5 h-5 text-slate-400" />
                      </div>
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery('')}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                          title="Limpiar búsqueda"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      )}
                    </div>

                    {searchQuery && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-indigo-50/50 px-4 py-2 border border-indigo-100 rounded-xl text-xs font-bold text-indigo-950">
                        <p className="flex items-center gap-1.5">
                          <span>🔍 Mostrando resultados para:</span>
                          <span className="bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded border border-indigo-200">"{searchQuery}"</span>
                        </p>
                        <button
                          onClick={() => setSearchQuery('')}
                          className="text-indigo-600 hover:text-indigo-800 underline uppercase tracking-wider cursor-pointer font-extrabold"
                        >
                          Restablecer Filtro
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* SECCIÓN TRANSPARENCIA: TUS ASAMBLEAS EJIDALES */}
                <div className="bg-white border-2 border-slate-200 rounded-[28px] p-6 md:p-8 shadow-sm text-left" id="seccion-asambleas">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3.5">
                      <div className="bg-indigo-100 p-3 rounded-xl">
                        <Users className="w-8 h-8 text-indigo-600" />
                      </div>
                      <div>
                        <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">Tus Asambleas</h3>
                        <p className="text-xs font-bold text-indigo-600 tracking-wider">REUNIONES COMUNITARIAS DEL EJIDO</p>
                      </div>
                    </div>

                    {/* Contador accesible de faltas */}
                    <div className="bg-slate-50 border-2 border-slate-200 px-4 py-2 rounded-xl font-extrabold text-[#1A1A1A] text-lg">
                      Inasistencias: <span className={faltasAsambleas > 0 ? 'text-rose-600' : 'text-emerald-600'}>{faltasAsambleas}</span>
                    </div>
                  </div>

                  {/* Guía informativa de control de asistencia */}
                  <p className="text-slate-600 text-sm font-semibold mb-5 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                    La asistencia a la asamblea ejidal es obligatoria para planear decisiones de agua y siembras. 
                    <span className="text-indigo-600 font-extrabold block mt-1">🔒 El registro de asistencia es certificado y modificado únicamente por la Mesa Directiva.</span>
                  </p>

                  {/* LISTA DE ASAMBLEAS */}
                  <div className="space-y-4">
                    {filteredAsambleas.length > 0 ? (
                      filteredAsambleas.map((item) => (
                        <div
                          key={item.id}
                          className={`w-full text-left ${
                            item.asistio
                              ? "flex flex-col sm:flex-row justify-between sm:items-center p-4 sm:p-4.5 bg-green-50/70 border-2 border-green-100 rounded-2xl text-green-950 gap-3"
                              : "flex flex-col sm:flex-row justify-between sm:items-center p-4 sm:p-4.5 bg-rose-50/70 border-2 border-rose-100 rounded-2xl text-rose-950 gap-3"
                          }`}
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="shrink-0">
                              {item.asistio ? (
                                <div className="bg-green-600 text-white rounded-full p-1.5 border border-green-750">
                                  <CheckCircle2 className="w-6 h-6" />
                                </div>
                              ) : (
                                <div className="bg-[#dc2626] text-white rounded-full p-1.5 border border-red-750">
                                  <XCircle className="w-6 h-6" />
                                </div>
                              )}
                            </div>
                            
                            <div className="flex flex-col text-left">
                              <span className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">{item.tipo}</span>
                              <div className="flex items-center gap-2 mt-1">
                                <Calendar className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                                <span className="text-xs sm:text-sm font-bold text-slate-500 uppercase">{item.fecha}</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <div className={`font-black text-base sm:text-lg ${item.asistio ? 'text-green-700' : 'text-rose-700'}`}>
                              {item.asistio ? "✓ ASISTIÓ" : "FALTÓ (Multa: 200)"}
                            </div>
                            <span className="text-[10px] sm:text-xs text-slate-550 font-bold block">
                              {item.asistio ? "Cumplido" : "Pendiente de abono"}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                        <p className="text-slate-500 font-semibold text-base">⚠️ Ninguna asamblea coincide con tu búsqueda de "{searchQuery}".</p>
                        <button
                          onClick={() => setSearchQuery('')}
                          className="mt-3 px-4 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold text-sm transition-all cursor-pointer"
                        >
                          Mostrar todo
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* SECCIÓN TRANSPARENCIA: TUS FAENAS */}
                <div className="bg-white border-2 border-slate-200 rounded-[28px] p-6 md:p-8 shadow-sm text-left" id="seccion-faenas">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3.5">
                      <div className="bg-orange-100 p-3 rounded-xl">
                        <Hammer className="w-8 h-8 text-orange-600" />
                      </div>
                      <div>
                        <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">Tus Faenas</h3>
                        <p className="text-xs font-bold text-orange-600 tracking-wider">TRABAJOS DE LIMPIEZA COMÚN DEL EJIDO</p>
                      </div>
                    </div>

                    {/* Contador de faenas incompletas */}
                    <div className="bg-slate-50 border-2 border-slate-200 px-4 py-2 rounded-xl font-extrabold text-[#1A1A1A] text-lg">
                      Incumplidas: <span className={faltasFaenas > 0 ? 'text-rose-600' : 'text-emerald-600'}>{faltasFaenas}</span>
                    </div>
                  </div>

                  {/* Guía en lenguaje campesino */}
                  <p className="text-slate-600 text-sm font-semibold mb-5 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                    Las faenas convocan a todos los ejidatarios a mantener limpios los accesos comunes y los canales de riego de siembra de temporal.
                    <span className="text-orange-600 font-extrabold block mt-1">🔒 El cumplimiento de faenas colectivas es verificado y avalado únicamente por la Mesa Directiva.</span>
                  </p>

                  {/* LISTA DE FAENAS */}
                  <div className="space-y-4">
                    {filteredFaenas.length > 0 ? (
                      filteredFaenas.map((item) => (
                        <div
                          key={item.id}
                          className={`w-full text-left ${
                            item.cumplio
                              ? "flex flex-col sm:flex-row justify-between sm:items-center p-4 sm:p-4.5 bg-green-50/70 border-2 border-green-100 rounded-2xl text-green-950 gap-3"
                              : "flex flex-col sm:flex-row justify-between sm:items-center p-4 sm:p-4.5 bg-rose-50/70 border-2 border-rose-100 rounded-2xl text-rose-950 gap-3"
                          }`}
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="shrink-0">
                              {item.cumplio ? (
                                <div className="bg-green-600 text-white rounded-full p-1.5 border border-green-750">
                                  <CheckCircle2 className="w-6 h-6" />
                                </div>
                              ) : (
                                <div className="bg-[#dc2626] text-white rounded-full p-1.5 border border-red-750">
                                  <XCircle className="w-6 h-6" />
                                </div>
                              )}
                            </div>
                            
                            <div className="flex flex-col text-left">
                              <span className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">{item.actividad}</span>
                              <div className="flex items-center gap-2 mt-1">
                                <AlertTriangle className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                                <span className="text-xs sm:text-sm font-bold text-slate-500 uppercase">{item.fecha}</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <div className={`font-black text-base sm:text-lg ${item.cumplio ? 'text-green-700' : 'text-rose-700'}`}>
                              {item.cumplio ? "✓ CUMPLIÓ" : "FALTÓ (Multa: 150)"}
                            </div>
                            <span className="text-[10px] sm:text-xs text-slate-550 font-bold block">
                              {item.cumplio ? "Trabajado" : "Pendiente de abono"}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                        <p className="text-slate-500 font-semibold text-base">⚠️ Ninguna faena coincide con tu búsqueda de "{searchQuery}".</p>
                        <button
                          onClick={() => {setSearchQuery('')}}
                          className="mt-3 px-4 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-750 rounded-xl font-bold text-sm transition-all cursor-pointer"
                        >
                          Mostrar todo
                        </button>
                      </div>
                    )}
                  </div>
                </div>

              </section>

            </div>

            {/* SECCIÓN PREGUNTAS CLAVE (Sleek Bordered Card) */}
            <section className="mt-8 bg-white border-2 border-slate-200 rounded-[32px] p-8 max-w-5xl mx-auto shadow-sm">
              <div className="flex items-center gap-4 mb-6 border-b border-slate-100 pb-4">
                <div className="bg-indigo-50 p-3 rounded-xl">
                  <Info className="w-7 h-7 text-indigo-600" />
                </div>
                <h3 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                  ¿Por qué se usa el Semáforo de Apoyos Ejidales?
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                  <span className="text-3xl block mb-2">🟢</span>
                  <h4 className="font-extrabold text-slate-900 text-lg mb-2">Verde: Buen Ejidatario</h4>
                  <p className="text-slate-650 text-sm font-bold leading-relaxed">
                    Estás al corriente de todas tus faenas ejidales y asambleas. Tu firma está liberada para que cobres tus apoyos, semillas y pensiones ejidales sin contratiempos.
                  </p>
                </div>
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                  <span className="text-3xl block mb-2">🟡</span>
                  <h4 className="font-extrabold text-slate-900 text-lg mb-2">Amarillo: Aviso Oportuno</h4>
                  <p className="text-slate-650 text-sm font-bold leading-relaxed">
                    Tienes una sola falta reportada recientemente. Tu apoyo se retiene de forma temporal para que acudas a compensar con trabajo ejidal o abones a la tesorería comunal.
                  </p>
                </div>
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                  <span className="text-3xl block mb-2">🔴</span>
                  <h4 className="font-extrabold text-slate-900 text-lg mb-2">Rojo: Suspensión Temporal</h4>
                  <p className="text-slate-650 text-sm font-bold leading-relaxed">
                    Tienes un total de multas acumuladas igual o mayor a $300 pesos o deudas vencidas. Debes acudir de urgencia a regularizar tu estatus de trabajo ejidal voluntario.
                  </p>
                </div>
              </div>
            </section>

            {/* SECCIÓN TRANSPARENCIA FINANCIERA (PÚBLICA PARA EL EJIDATARIO) */}
            <div className="mt-12 pt-12 border-t-2 border-slate-200/80">
              <FinancePanel isAdmin={false} />
            </div>

          </div>
        ) : (
          /* ==================== VISTA ADMINISTRADOR ==================== */
          <div className="space-y-8">
            {!isAdminAuthenticated ? (
              /* PANTALLA LOGIN DE ADMINISTRADOR */
              <div className="max-w-md mx-auto my-12 bg-white border-2 border-slate-200 rounded-[32px] p-8 shadow-xl text-center">
                <div className="w-20 h-20 bg-indigo-50 text-indigo-650 rounded-2xl border-2 border-indigo-100 flex items-center justify-center mx-auto mb-6">
                  <Lock className="w-10 h-10 text-indigo-600 animate-pulse" />
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900 leading-tight">Acceso Directivo Requerido</h3>
                <p className="text-slate-500 text-sm font-semibold mt-1.5">
                  Para registrar ingresos, egresos y auditar adeudos debes autenticar el PIN de la Mesa Ejidal.
                </p>

                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (adminPin === '1234') {
                      setIsAdminAuthenticated(true);
                      setPinError('');
                    } else {
                      setPinError('PIN incorrecto. Por favor, inténtelo de nuevo.');
                    }
                  }}
                  className="mt-6 space-y-4"
                >
                  <div className="text-left">
                    <label htmlFor="input-pin-admin" className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1.5">PIN DE ACCESO</label>
                    <div className="relative">
                      <input
                        type="password"
                        id="input-pin-admin"
                        maxLength={4}
                        placeholder="••••"
                        value={adminPin}
                        onChange={(e) => {
                          setAdminPin(e.target.value);
                          setPinError('');
                        }}
                        className="w-full text-center text-2xl font-black text-slate-950 bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 rounded-xl py-3 tracking-widest focus:outline-none"
                      />
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 pointer-events-none">
                        <Key className="w-5 h-5 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  {pinError && (
                    <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl text-left">
                      ⚠️ {pinError}
                    </p>
                  )}



                  <button
                    type="submit"
                    className="w-full py-4 px-6 bg-indigo-650 hover:bg-indigo-700 text-white rounded-xl font-black text-base shadow-md transition-all cursor-pointer border-b-4 border-indigo-900"
                  >
                    🔓 Iniciar Sesión de Administrador
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentRole('ejidatario')}
                    className="w-full py-2 text-slate-500 hover:text-slate-800 text-xs font-extrabold uppercase tracking-widest cursor-pointer mt-1"
                  >
                    Volver a Vista Ejidatario
                  </button>
                </form>
              </div>
            ) : (
              /* SISTEMA DE GESTIÓN ADMINISTRATIVA COMPLETO */
              <div className="space-y-10">

                {/* BARRA DE NAVEGACIÓN DE MÓDULOS DE REGISTRO RÁPIDO */}
                <div className="bg-slate-900 border-2 border-slate-800 rounded-3xl p-4 sm:p-5 shadow-lg text-left animate-in fade-in-50">
                  <div className="flex items-center gap-2 mb-3.5 border-b border-slate-805 border-slate-800 pb-2 flex-wrap">
                    <span className="text-xl">⚙️</span>
                    <div>
                      <h4 className="text-sm font-black text-white uppercase tracking-wider">Módulos de Registro y Gestión</h4>
                      <p className="text-[10px] text-indigo-400 font-extrabold uppercase">Presiona un botón para dirigirte directo al módulo de trabajo</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <button
                      onClick={() => {
                        const el = document.getElementById('modulo-comunicados');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex flex-col items-center justify-center p-3 bg-slate-950 hover:bg-slate-800 border-2 border-slate-800 hover:border-indigo-500 rounded-2xl text-center cursor-pointer transition-all gap-1.5 text-white active:scale-95 group shadow-inner"
                    >
                      <span className="text-xl sm:text-2xl group-hover:scale-110 transition-transform">📢</span>
                      <span className="text-[10px] sm:text-xs font-black tracking-tight block">Comunicados</span>
                    </button>

                    <button
                      onClick={() => {
                        const el = document.getElementById('modulo-lista');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex flex-col items-center justify-center p-3 bg-slate-950 hover:bg-slate-800 border-2 border-slate-800 hover:border-amber-500 rounded-2xl text-center cursor-pointer transition-all gap-1.5 text-white active:scale-95 group shadow-inner"
                    >
                      <span className="text-xl sm:text-2xl group-hover:scale-110 transition-transform">🗳️</span>
                      <span className="text-[10px] sm:text-xs font-black tracking-tight block">Pase de Lista</span>
                    </button>

                    <button
                      onClick={() => {
                        const el = document.getElementById('modulo-cartera');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex flex-col items-center justify-center p-3 bg-slate-950 hover:bg-slate-800 border-2 border-slate-800 hover:border-rose-500 rounded-2xl text-center cursor-pointer transition-all gap-1.5 text-white active:scale-95 group shadow-inner"
                    >
                      <span className="text-xl sm:text-2xl group-hover:scale-110 transition-transform">📊</span>
                      <span className="text-[10px] sm:text-xs font-black tracking-tight block">Cartera Vencida</span>
                    </button>

                    <button
                      onClick={() => {
                        const el = document.getElementById('modulo-padron');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex flex-col items-center justify-center p-3 bg-slate-950 hover:bg-slate-800 border-2 border-slate-800 hover:border-emerald-500 rounded-2xl text-center cursor-pointer transition-all gap-1.5 text-white active:scale-95 group shadow-inner"
                    >
                      <span className="text-xl sm:text-2xl group-hover:scale-110 transition-transform">👥</span>
                      <span className="text-[10px] sm:text-xs font-black tracking-tight block">Padrón Ejidal</span>
                    </button>

                    <button
                      onClick={() => {
                        const el = document.getElementById('modulo-ficha');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex flex-col items-center justify-center p-3 bg-slate-950 hover:bg-slate-800 border-2 border-slate-800 hover:border-sky-500 rounded-2xl text-center cursor-pointer transition-all gap-1.5 text-white active:scale-95 group shadow-inner"
                    >
                      <span className="text-xl sm:text-2xl group-hover:scale-110 transition-transform">🪪</span>
                      <span className="text-[10px] sm:text-xs font-black tracking-tight block">Ficha de Cuentas</span>
                    </button>

                    <button
                      onClick={() => {
                        const el = document.getElementById('modulo-finanzas');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex flex-col items-center justify-center p-3 bg-slate-950 hover:bg-slate-800 border-2 border-slate-800 hover:border-indigo-400 rounded-2xl text-center cursor-pointer transition-all gap-1.5 text-white active:scale-95 group shadow-inner"
                    >
                      <span className="text-xl sm:text-2xl group-hover:scale-110 transition-transform">💰</span>
                      <span className="text-[10px] sm:text-xs font-black tracking-tight block">Caja Chica</span>
                    </button>
                  </div>
                </div>

                {/* CONTROLES COMUNALES (AVISOS Y PASE DE LISTA) (User Intent) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  
                  {/* CARD A (5 columnas): PUBLICAR NUEVO COMUNICADO */}
                  <div id="modulo-comunicados" className="lg:col-span-5 bg-white border-2 border-slate-200 rounded-[28px] p-6 md:p-8 shadow-sm text-left flex flex-col justify-between scroll-mt-24">
                    <div>
                      <div className="flex items-center gap-3 mb-5 border-b border-slate-150 pb-4">
                        <span className="text-2xl">📢</span>
                        <div>
                          <h3 className="text-xl font-black text-slate-850">Publicar Comunicado</h3>
                          <p className="text-xs text-indigo-600 font-extrabold uppercase tracking-wider font-mono">TABLERO DE AVISOS EJIDALES</p>
                        </div>
                      </div>

                      <p className="text-slate-600 text-xs font-semibold mb-5 leading-relaxed">
                        Redacta bandos solemnes, convocatorias o noticias para que les aparezcan en tiempo real en los perfiles de todos los ejidatarios.
                      </p>

                      <form onSubmit={handleAgregarAviso} className="space-y-4">
                        <div>
                          <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5" htmlFor="input-aviso-titulo">Título del Comunicado</label>
                          <input
                            type="text"
                            id="input-aviso-titulo"
                            placeholder="Sustitución de válvula en canal de riego..."
                            value={nuevoAvisoTitulo}
                            onChange={(e) => setNuevoAvisoTitulo(e.target.value)}
                            className="w-full px-3.5 py-2 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-indigo-500 text-sm"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5" htmlFor="input-aviso-cont">Contenido Completo</label>
                          <textarea
                            id="input-aviso-cont"
                            rows={3}
                            placeholder="Compañeros ejidatarios, se les comunica que..."
                            value={nuevoAvisoContenido}
                            onChange={(e) => setNuevoAvisoContenido(e.target.value)}
                            className="w-full px-3.5 py-2 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-indigo-500 text-sm"
                            required
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5" htmlFor="input-aviso-tipo">Tipo de Aviso</label>
                            <select
                              id="input-aviso-tipo"
                              value={nuevoAvisoTipo}
                              onChange={(e) => setNuevoAvisoTipo(e.target.value as any)}
                              className="w-full px-3 py-2 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-indigo-500 text-sm"
                            >
                              <option value="noticia">🌾 Noticia Ejidal</option>
                              <option value="asamblea">🗳️ Convocatoria Asamblea</option>
                              <option value="faena">🛠️ Faena de Trabajo</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-2 mt-4 text-left">
                            <input
                              type="checkbox"
                              id="input-aviso-urg"
                              checked={nuevoAvisoUrgente}
                              onChange={(e) => setNuevoAvisoUrgente(e.target.checked)}
                              className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                            />
                            <label htmlFor="input-aviso-urg" className="text-xs font-black text-rose-600 uppercase tracking-widest cursor-pointer select-none flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> ¿Es urgente?
                            </label>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full mt-2 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs transition-all cursor-pointer border-b-4 border-indigo-850"
                        >
                          Emitir Comunicado Oficial 📢
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* CARD B (7 columnas): CONTROL DE PASE DE LISTA EN ASAMBLEAS */}
                  <div id="modulo-lista" className="lg:col-span-7 bg-white border-2 border-slate-200 rounded-[28px] p-6 md:p-8 shadow-sm text-left flex flex-col justify-between scroll-mt-24">
                    <div>
                      <div className="flex items-center justify-between gap-4 mb-5 border-b border-slate-150 pb-4 flex-wrap">
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">🗳️</span>
                          <div>
                            <h3 className="text-xl font-black text-slate-850">Pase de Lista</h3>
                            <p className="text-xs text-amber-600 font-extrabold uppercase tracking-wider font-mono">COMISARIADO Y MESA DE DEBATES</p>
                          </div>
                        </div>

                        {/* Dropdown para elegir Asamblea Activa */}
                        <div>
                          <select
                            value={selectedAsambleaParaLista}
                            onChange={(e) => setSelectedAsambleaParaLista(e.target.value)}
                            className="bg-indigo-50 border-2 border-indigo-200 py-1.5 px-3 rounded-xl font-black text-xs text-indigo-900 focus:outline-none shrink-0"
                          >
                            {todasLasAsambleasConvocadas.map((tipo) => (
                              <option key={tipo} value={tipo}>
                                🗳️ {tipo}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* FORMULARIO ASIGNAR NUEVA ASAMBLEA GENERAL */}
                      <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl mb-5 text-left">
                        <h4 className="text-xs font-black text-slate-700 uppercase tracking-widest mb-3 flex items-center gap-1">
                          <span>➕ Convocar Nueva Asamblea General:</span>
                        </h4>
                        
                        <form onSubmit={handleAsignarNuevaAsambleaGral} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-6 text-left">
                            <label htmlFor="input-new-as-tipo" className="block text-[9px] font-black text-slate-500 uppercase mb-1">Concepto / Nombre de la Asamblea</label>
                            <input
                              type="text"
                              id="input-new-as-tipo"
                              placeholder="Ej. Asamblea de Cuentas Mayo 2026"
                              value={nuevaAsambleaTipo}
                              onChange={(e) => setNuevaAsambleaTipo(e.target.value)}
                              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                              required
                            />
                          </div>

                          <div className="sm:col-span-3 text-left">
                            <label htmlFor="input-new-as-fec" className="block text-[9px] font-black text-slate-500 uppercase mb-1">Fecha</label>
                            <input
                              type="text"
                              id="input-new-as-fec"
                              placeholder="25 de Mayo, 2026"
                              value={nuevaAsambleaFecha}
                              onChange={(e) => setNuevaAsambleaFecha(e.target.value)}
                              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                              required
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <button
                              type="submit"
                              className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-lg transition-all border-b-2 border-emerald-800 cursor-pointer"
                            >
                              Convocar 🗳️
                            </button>
                          </div>
                        </form>
                      </div>

                      <p className="text-slate-500 text-[10px] font-extrabold uppercase tracking-wider mb-2 font-mono">
                        NÓMINA DE SOCIOS PARA: <span className="text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-150">{selectedAsambleaParaLista}</span>
                      </p>

                      {/* LISTA COMPLETA DE REGISTRO DE ASISTENCIAS */}
                      <div className="max-h-[220px] overflow-y-auto border border-slate-200 rounded-2xl pr-1 text-left bg-slate-50/20">
                        <div className="divide-y divide-slate-150">
                          {ejidatariosList.map(ej => {
                            // Encontrar el registro de esta asamblea en el ejidatario
                            const r = (ej.asambleas || []).find(a => a.tipo === selectedAsambleaParaLista);
                            const asistio = r ? r.asistio : false;
                            
                            return (
                              <div key={"lista_" + ej.id} className="p-3 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="text-xl shrink-0">
                                    {ej.genero === 'F' ? '👵' : '👴'}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-extrabold text-xs text-slate-900 truncate leading-tight">{ej.nombre}</p>
                                    <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider">Socio de {ej.ejido.split(",")[0]}</span>
                                  </div>
                                </div>

                                <div className="flex gap-2">
                                  <button
                                    onClick={() => setAsistenciaAsambleaGral(selectedAsambleaParaLista, ej.id, true)}
                                    className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                      asistio 
                                        ? 'bg-emerald-500 text-white shadow-sm' 
                                        : 'bg-white hover:bg-slate-100 text-slate-500 border border-slate-200'
                                    }`}
                                  >
                                    Asistió (✓)
                                  </button>
                                  <button
                                    onClick={() => setAsistenciaAsambleaGral(selectedAsambleaParaLista, ej.id, false)}
                                    className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                      !asistio 
                                        ? 'bg-rose-500 text-white shadow-sm' 
                                        : 'bg-white hover:bg-slate-100 text-slate-500 border border-slate-200'
                                    }`}
                                  >
                                    Faltó (❌)
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                    </div>
                  </div>

                </div>

                {/* =========================================================================
                     1. RESUMEN GLOBAL DE CARTERA VENCIDA AGRUPADO POR CONCEPTOS
                     ========================================================================= */}
                <div id="modulo-cartera" className="bg-slate-900 text-white rounded-[32px] p-6 md:p-8 border-4 border-slate-800 shadow-xl scroll-mt-24">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 border-b border-indigo-950 pb-5">
                    <div className="text-left">
                      <p className="text-amber-400 text-xs font-black tracking-widest uppercase">AUDITORÍA FINANCIERA GENERAL</p>
                      <h3 className="text-2xl md:text-3xl font-black text-white leading-tight flex items-center gap-2">
                        📊 Cartera Vencida y Adeudos Colectivos
                      </h3>
                      <p className="text-slate-400 text-sm font-semibold mt-1">
                        Saldos totales pendientes de cobro en el ejido, organizados por concepto de aportación.
                      </p>
                    </div>
                    
                    <div className="bg-indigo-950/80 px-5 py-3 rounded-2xl border border-indigo-850 text-right">
                      <p className="text-[10px] text-indigo-400 font-black uppercase tracking-wider">TOTAL DE CUENTAS POR COBRAR</p>
                      <p className="text-2xl md:text-3xl font-black text-amber-400">
                        ${(totalAguaGral + totalFiestaGral + listadoDeudoresMultas.reduce((s, d) => s + d.multa, 0)).toLocaleString('es-MX')} MXN
                      </p>
                    </div>
                  </div>

                  {/* GRID DE FILTRADO POR CONCEPTOS */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    
                    {/* ENTRADA 1: COBRO DE AGUA POTABLE */}
                    <div className="bg-slate-950 border-2 border-[#1E293B] rounded-2xl p-5 text-left flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2.5 mb-4 text-sky-400">
                          <div className="bg-sky-950 p-2 rounded-xl">
                            <Droplets className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-sm text-slate-100 uppercase tracking-wider">Agua Potable</h4>
                            <p className="text-xs text-slate-400">Mantenimiento de tuberías y pozos</p>
                          </div>
                        </div>

                        <div className="bg-slate-900 rounded-xl p-3 mb-4 flex justify-between items-center border border-slate-800">
                          <span className="text-xs font-bold text-slate-400 uppercase">Subtotal Adeudo:</span>
                          <span className="text-lg font-black text-sky-400">${totalAguaGral.toLocaleString('es-MX')}</span>
                        </div>

                        <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                          {ejidatariosList.filter(e => (e.debeAgua || 0) > 0).length > 0 ? (
                            ejidatariosList.filter(e => (e.debeAgua || 0) > 0).map(ej => (
                              <div key={"agua_" + ej.id} className="flex justify-between items-center text-xs bg-slate-900/60 p-2 rounded-lg border border-slate-850">
                                <span className="font-bold text-slate-200 truncate max-w-[120px]">{ej.nombre}</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-sky-400 font-mono">${ej.debeAgua}</span>
                                  <button
                                    onClick={() => liquidarDeudaConcepto(ej.id, 'agua')}
                                    className="px-2 py-0.5 bg-sky-600/25 text-sky-400 border border-sky-500/30 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-black rounded uppercase tracking-wider cursor-pointer transition-all"
                                    title="Marcar como pagado de inmediato"
                                  >
                                    Cobrar
                                  </button>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="text-slate-500 text-xs italic py-4 text-center">¡Nadie debe agua potable!</p>
                          )}
                        </div>

                        {/* MÓDULO INTERACTIVO DE SIMULACIÓN Y FACTURACIÓN DE AGUA */}
                        <div className="mt-4 pt-4 border-t border-slate-850 flex flex-col gap-2.5">
                          <div className="flex items-center justify-between gap-1.5 bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Simular Fecha:</span>
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => {
                                  const d = new Date();
                                  d.setDate(25); // día 25 (Aviso de 10 días activo)
                                  setFechaSimulada(d);
                                }}
                                className={`px-2 py-1 text-[9px] font-black rounded-lg uppercase tracking-wider transition-all cursor-pointer ${
                                  fechaSimulada && fechaSimulada.getDate() === 25
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                                title="Simular Día 25 (Aviso activo)"
                              >
                                Día 25
                              </button>
                              <button
                                onClick={() => {
                                  const d = new Date();
                                  d.setDate(15); // día 15 (Sin advertencia)
                                  setFechaSimulada(d);
                                }}
                                className={`px-2 py-1 text-[9px] font-black rounded-lg uppercase tracking-wider transition-all cursor-pointer ${
                                  fechaSimulada && fechaSimulada.getDate() === 15
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-slate-100 bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                                title="Simular Día 15 (Sin Advertencia)"
                              >
                                Día 15
                              </button>
                              {fechaSimulada && (
                                <button
                                  onClick={() => setFechaSimulada(null)}
                                  className="px-2 py-1 text-[9px] bg-rose-950 hover:bg-rose-900 border border-rose-850 text-rose-250 font-extrabold rounded-lg cursor-pointer"
                                  title="Fecha real del sistema"
                                >
                                  Real
                                </button>
                              )}
                            </div>
                          </div>

                          <button
                            onClick={forzarCargoCobroMensual_100}
                            disabled={estaBuscandoCargos}
                            className="w-full py-2.5 bg-sky-950/60 hover:bg-sky-900 border border-sky-800/80 text-sky-400 font-black text-[10px] rounded-xl uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm hover:text-white disabled:opacity-50"
                          >
                            ⚡ Aplicar Cargo Extra ($100 a todos)
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* ENTRADA 2: MULTAS EJIDALES POR INCUMPLIMIENTO */}
                    <div className="bg-slate-950 border-2 border-[#1E293B] rounded-2xl p-5 text-left flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2.5 mb-4 text-rose-450 text-rose-400">
                          <div className="bg-rose-955 bg-rose-950/80 p-2 rounded-xl">
                            <XCircle className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-sm text-slate-100 uppercase tracking-wider">Multas de Tareas</h4>
                            <p className="text-xs text-slate-400">Faltas de asamblea y faenas</p>
                          </div>
                        </div>

                        <div className="bg-slate-900 rounded-xl p-3 mb-4 flex justify-between items-center border border-slate-800">
                          <span className="text-xs font-bold text-slate-400 uppercase">Subtotal Adeudo:</span>
                          <span className="text-lg font-black text-rose-400">
                            ${listadoDeudoresMultas.reduce((s, d) => s + d.multa, 0).toLocaleString('es-MX')}
                          </span>
                        </div>

                        <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                          {listadoDeudoresMultas.length > 0 ? (
                            listadoDeudoresMultas.map(item => (
                              <div key={"multas_" + item.id} className="flex justify-between items-center text-xs bg-slate-900/60 p-2 rounded-lg border border-slate-850">
                                <span className="font-bold text-slate-200 truncate max-w-[110px]">{item.nombre}</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-rose-400 font-mono">${item.multa}</span>
                                  <button
                                    onClick={() => liquidarDeudaConcepto(item.id, 'multas')}
                                    className="px-2 py-0.5 bg-rose-600/20 text-rose-400 border border-rose-500/30 hover:bg-rose-500 hover:text-slate-950 text-[10px] font-black rounded uppercase tracking-wider cursor-pointer transition-all"
                                    title="Regularizar estatus ejidal a corriente"
                                  >
                                    Saldar
                                  </button>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="text-slate-500 text-xs italic py-4 text-center">¡Todos en verde sin multas!</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ENTRADA 3: CUOTAS FIESTA DE ANIVERSARIO */}
                    <div className="bg-slate-950 border-2 border-[#1E293B] rounded-2xl p-5 text-left flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2.5 mb-4 text-amber-400">
                          <div className="bg-amber-950 p-2 rounded-xl">
                            <Award className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-sm text-slate-100 uppercase tracking-wider">Fiesta de Aniversario</h4>
                            <p className="text-xs text-slate-400">Cooperación anual de la comunidad</p>
                          </div>
                        </div>

                        <div className="bg-slate-900 rounded-xl p-3 mb-4 flex justify-between items-center border border-slate-800">
                          <span className="text-xs font-bold text-slate-400 uppercase">Subtotal Adeudo:</span>
                          <span className="text-lg font-black text-amber-400">${totalFiestaGral.toLocaleString('es-MX')}</span>
                        </div>

                        <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                          {ejidatariosList.filter(e => (e.debeFiesta || 0) > 0).length > 0 ? (
                            ejidatariosList.filter(e => (e.debeFiesta || 0) > 0).map(ej => (
                              <div key={"fiesta_" + ej.id} className="flex justify-between items-center text-xs bg-slate-900/60 p-2 rounded-lg border border-slate-850">
                                <span className="font-bold text-slate-200 truncate max-w-[120px]">{ej.nombre}</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-amber-400 font-mono">${ej.debeFiesta}</span>
                                  <button
                                    onClick={() => liquidarDeudaConcepto(ej.id, 'fiesta')}
                                    className="px-2 py-0.5 bg-amber-600/25 text-amber-400 border border-amber-500/30 hover:bg-amber-500 hover:text-slate-950 text-[10px] font-black rounded uppercase tracking-wider cursor-pointer transition-all"
                                    title="Marcar como pagado de inmediato"
                                  >
                                    Cobrar
                                  </button>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="text-slate-500 text-xs italic py-4 text-center">¡Todas las cuotas de fiesta pagadas!</p>
                          )}
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* =========================================================================
                     2. REGISTRO Y PERFIL COMPLETO DE EJIDATARIOS + FORMULARIO NUEVO
                     ========================================================================= */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  
                  {/* COLUMNA REGISTRO (7 columnas): Listado Completo */}
                  <div id="modulo-padron" className="lg:col-span-7 bg-white border-2 border-slate-200 rounded-[32px] p-6 shadow-sm flex flex-col justify-between text-left scroll-mt-24">
                    <div>
                      <div className="flex justify-between items-start mb-5 pb-4 border-b border-slate-100">
                        <div>
                          <h4 className="text-2xl font-black text-slate-900 flex items-center gap-2 leading-none">
                            <span>👥</span> Registro General de Ejidatarios
                          </h4>
                          <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mt-1">
                            Padrón oficial del Ejido San Isidro con situación de pagos
                          </p>
                        </div>
                        
                        <span className="bg-indigo-50 border border-indigo-200 text-indigo-950 font-black px-3.5 py-1.5 rounded-xl text-sm">
                          Total: {ejidatariosList.length}
                        </span>
                      </div>

                      {/* TABLA DE REGISTRO */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                          <thead>
                            <tr className="border-b-2 border-slate-200 text-slate-500 text-xs font-black tracking-wider uppercase bg-slate-50 rounded-xl">
                              <th className="py-3 px-3">Ejidatario</th>
                              <th className="py-3 px-2 text-center">Estatus</th>
                              <th className="py-3 px-2 text-right">Adeudo</th>
                              <th className="py-3 px-3 text-right">Acción</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ejidatariosList.map(ej => {
                              // Calcular semáforo para este ejidatario en particular
                              const statusSect = calcularEstadoSemaforo(ej.faenas, ej.asambleas);
                              const totalDeudaEj = (ej.debeAgua || 0) + (ej.debeFiesta || 0) + statusSect.totalMultas;
                              
                              return (
                                <tr 
                                  key={ej.id} 
                                  className={`transition-colors hover:bg-slate-50/80 ${selectedId === ej.id ? 'bg-indigo-50/30' : ''}`}
                                >
                                  <td className="py-3 px-3 flex items-center gap-2.5">
                                    <span className="text-2xl">{ej.genero === 'F' ? '👵' : '👴'}</span>
                                    <div>
                                      <p className="font-extrabold text-slate-900 leading-tight">{ej.nombre}</p>
                                      <p className="text-[10px] text-slate-400 font-bold uppercase">{ej.ejido.split(",")[0]}</p>
                                    </div>
                                  </td>
                                  <td className="py-3 px-2 text-center">
                                    <span className={`inline-flex items-center gap-1.5 text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full border ${
                                      statusSect.color === 'verde' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                                      statusSect.color === 'amarillo' ? 'bg-amber-50 text-amber-700 border-amber-300' :
                                      'bg-rose-50 text-rose-700 border-rose-300'
                                    }`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${
                                        statusSect.color === 'verde' ? 'bg-emerald-500' :
                                        statusSect.color === 'amarillo' ? 'bg-amber-500' : 'bg-rose-500'
                                      }`} />
                                      {statusSect.color}
                                    </span>
                                  </td>
                                  <td className="py-3 px-2 text-right">
                                    <span className={`font-black font-mono text-sm leading-tight ${totalDeudaEj > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                      ${totalDeudaEj}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-right">
                                    <button
                                      onClick={() => setSelectedId(ej.id)}
                                      className={`px-3 py-1.5 text-xs font-black rounded-lg cursor-pointer transition-all ${
                                        selectedId === ej.id
                                          ? 'bg-indigo-600 text-white'
                                          : 'bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200'
                                      }`}
                                    >
                                      Ver Perfil
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* FORMULARIO DE REGISTRO NUEVO */}
                    <div className="mt-8 pt-6 border-t border-slate-150">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="bg-indigo-50 p-2 rounded-xl text-indigo-650">
                          <UserPlus className="w-5 h-5 text-indigo-600" />
                        </div>
                        <div>
                          <h5 className="font-extrabold text-slate-900 leading-tight">Registrar Nuevo Ejidatario</h5>
                          <p className="text-[10px] text-slate-500 font-semibold uppercase">Alta inmediata con asignación de deudas iniciales</p>
                        </div>
                      </div>

                      {/* Alertas de Registro */}
                      {registroExitoso && (
                        <div className="mb-4 p-3.5 bg-emerald-50 border-2 border-emerald-200 text-emerald-900 rounded-2xl flex items-center gap-2.5 text-xs font-bold font-sans">
                          <span className="text-xl">✅</span>
                          <div>
                            <p className="font-extrabold text-emerald-950">¡Socio Incorporado!</p>
                            <p className="text-[10px] text-emerald-800 font-semibold uppercase">El nuevo ejidatario ha sido guardado y sincronizado de forma segura en la base de datos central.</p>
                          </div>
                        </div>
                      )}

                      {registroError && (
                        <div className="mb-4 p-3.5 bg-rose-50 border-2 border-rose-200 text-rose-950 rounded-2xl flex items-center gap-2.5 text-xs font-bold font-sans">
                          <span className="text-xl">⚠️</span>
                          <div>
                            <p className="font-extrabold text-rose-950">Error del Servidor</p>
                            <p className="text-[10px] text-rose-800 font-semibold uppercase mt-0.5">{registroError}</p>
                          </div>
                        </div>
                      )}

                      <form onSubmit={handleAddEjidatario} className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        <div className="sm:col-span-5 text-left">
                          <label htmlFor="form-new-nombre" className="block text-[10px] font-black text-slate-500 uppercase">Nombre Completo</label>
                          <input
                            type="text"
                            id="form-new-nombre"
                            required
                            placeholder="Ej. Manuel Sánchez"
                            value={nuevoNombre}
                            onChange={(e) => setNuevoNombre(e.target.value)}
                            className="w-full mt-1 px-3 py-2 text-sm font-bold bg-slate-50 border-2 border-slate-200 focus:border-indigo-505 focus:border-indigo-500 rounded-lg focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-3 text-left">
                          <label className="block text-[10px] font-black text-slate-500 uppercase">Género</label>
                          <div className="grid grid-cols-2 gap-1.5 mt-1">
                            <button
                              type="button"
                              onClick={() => setNuevoGenero('M')}
                              className={`py-1.5 text-xs font-black rounded-lg border-2 cursor-pointer ${
                                nuevoGenero === 'M' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              👴 M
                            </button>
                            <button
                              type="button"
                              onClick={() => setNuevoGenero('F')}
                              className={`py-1.5 text-xs font-black rounded-lg border-2 cursor-pointer ${
                                nuevoGenero === 'F' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              👵 F
                            </button>
                          </div>
                        </div>

                        <div className="sm:col-span-2 text-left">
                          <label htmlFor="form-new-agua" className="block text-[10px] font-black text-slate-500 uppercase">Debe Agua ($)</label>
                          <input
                            type="number"
                            id="form-new-agua"
                            min="0"
                            value={nuevoDebeAgua}
                            onChange={(e) => setNuevoDebeAgua(e.target.value)}
                            className="w-full mt-1 px-3 py-2 text-sm font-bold bg-slate-50 border-2 border-slate-200 focus:border-indigo-550 focus:border-indigo-500 rounded-lg focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2 text-left">
                          <label htmlFor="form-new-fiesta" className="block text-[10px] font-black text-slate-500 uppercase">Debe Fiesta ($)</label>
                          <input
                            type="number"
                            id="form-new-fiesta"
                            min="0"
                            value={nuevoDebeFiesta}
                            onChange={(e) => setNuevoDebeFiesta(e.target.value)}
                            className="w-full mt-1 px-3 py-2 text-sm font-bold bg-slate-50 border-2 border-slate-200 focus:border-indigo-550 focus:border-indigo-500 rounded-lg focus:outline-none"
                          />
                        </div>



                        <div className="sm:col-span-12">
                          <button
                            type="submit"
                            className="w-full py-2.5 bg-indigo-650 hover:bg-indigo-700 text-white rounded-xl font-black text-sm shadow cursor-pointer border-b-2 border-indigo-900"
                          >
                            + Guardar e Incorporar al Registro General
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>

                  {/* COLUMNA PERFIL DETALLADO + CONTROL (5 columnas): Detalle e Historial */}
                  <div id="modulo-ficha" className="lg:col-span-5 bg-white border-2 border-slate-200 rounded-[32px] p-6 shadow-sm text-left flex flex-col justify-between scroll-mt-24">
                    <div>
                      <div className="flex justify-between items-center pb-4 border-b border-slate-100 mb-5">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">🪪</span>
                          <div>
                            <h4 className="font-extrabold text-slate-900 leading-tight">Ficha de Perfil Ejidal</h4>
                            <p className="text-[10px] text-slate-500 font-bold uppercase">Control de situaciones particulares</p>
                          </div>
                        </div>

                        <button
                          onClick={reiniciarPerfil}
                          title="Restablecer valores predeterminados"
                          className="p-2 text-slate-400 hover:text-slate-900 rounded-xl hover:bg-slate-50 cursor-pointer"
                        >
                          <RefreshCw className="w-5 h-5 text-indigo-500" />
                        </button>
                      </div>

                      {/* DETALLE PRINCIPAL DEL INTEGRANTE */}
                      <div className="bg-slate-50 border border-slate-150 rounded-2xl p-4 mb-4">
                        <div className="flex items-center gap-4">
                          <div className="text-4xl bg-indigo-100 hover:scale-105 transition-transform p-2.5 rounded-full border border-indigo-200">
                            {currentEjidatario.genero === 'F' ? '👵' : '👴'}
                          </div>
                          <div>
                            <h5 className="font-black text-xl text-slate-900 leading-tight">{currentEjidatario.nombre}</h5>
                            <p className="text-xs text-indigo-600 font-extrabold mt-0.5">Socio de {currentEjidatario.ejido}</p>
                            
                            <div className="flex items-center gap-2 mt-2">
                              {/* Semáforo visual compacto */}
                              <span className={`w-3.5 h-3.5 rounded-full border border-white shadow-sm block ${
                                color === 'verde' ? 'bg-emerald-500' : color === 'amarillo' ? 'bg-amber-400' : 'bg-rose-500'
                              }`}></span>
                              <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider">
                                {mensaje.split("!")[1] || mensaje}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* CAMPOS MANUALES DE EDICIÓN DE DEUDO */}
                      <div className="bg-white border-2 border-slate-100 rounded-2xl p-4 mb-5">
                        <h6 className="text-xs font-black text-slate-700 uppercase tracking-widest border-b border-slate-100 pb-2 mb-3">Adjustar Cuentas de este Perfil</h6>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div className="text-left">
                            <label htmlFor="input-man-agua" className="block text-[10px] font-black text-slate-500 uppercase tracking-wider">Deuda de Agua ($)</label>
                            <input
                              type="number"
                              id="input-man-agua"
                              min="0"
                              value={currentEjidatario.debeAgua ?? 0}
                              onChange={async (e) => {
                                const val = parseFloat(e.target.value) || 0;
                                const updatedEj = { ...currentEjidatario, debeAgua: val };
                                try {
                                  await setDoc(doc(db, 'ejidatarios', selectedId), updatedEj);
                                } catch (err) {
                                  handleFirestoreError(err, OperationType.WRITE, `ejidatarios/${selectedId}`);
                                }
                              }}
                              className="w-full mt-1 px-3 py-1.5 text-sm font-black text-slate-900 bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg focus:outline-none"
                            />
                          </div>

                          <div className="text-left">
                            <label htmlFor="input-man-fiesta" className="block text-[10px] font-black text-slate-500 uppercase tracking-wider">Deuda de Fiesta ($)</label>
                            <input
                                type="number"
                                id="input-man-fiesta"
                                min="0"
                                value={currentEjidatario.debeFiesta ?? 0}
                                onChange={async (e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  const updatedEj = { ...currentEjidatario, debeFiesta: val };
                                  try {
                                    await setDoc(doc(db, 'ejidatarios', selectedId), updatedEj);
                                  } catch (err) {
                                    handleFirestoreError(err, OperationType.WRITE, `ejidatarios/${selectedId}`);
                                  }
                                }}
                                className="w-full mt-1 px-3 py-1.5 text-sm font-black text-slate-900 bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* GRID DE TOGGLES ASAMBLEAS Y JORNADAS */}
                      <div className="space-y-4">
                        {/* Asambleas checklist control */}
                        <div className="border border-slate-150 rounded-2xl p-4 bg-slate-50/50">
                          <h6 className="font-extrabold text-slate-900 text-xs mb-2.5 flex items-center gap-1.5">
                            <span>🗳️</span> Cumplimiento en Reconciliaciones de Asamblea
                          </h6>
                          <div className="space-y-2">
                            {asambleas.map((as) => (
                              <button
                                key={"ctr_as_" + as.id}
                                onClick={() => toggleAsamblea(as.id)}
                                className={`w-full text-[11px] font-bold px-3 py-2 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                                  as.asistio
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950 hover:bg-emerald-100/30'
                                    : 'bg-rose-50 border-rose-200 text-rose-955 hover:bg-rose-100/30'
                                }`}
                              >
                                <span>{as.tipo}</span>
                                <span className="font-black shrink-0 ml-2">
                                  {as.asistio ? '✓ ASISTIÓ' : '❌ FALTÓ ($200)'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Faenas checklist control */}
                        <div className="border border-slate-150 rounded-2xl p-4 bg-slate-50/50">
                          <h6 className="font-extrabold text-slate-900 text-xs mb-2.5 flex items-center gap-1.5">
                            <span>🛠️</span> Cumplimiento en Faenas de Trabajo Colectivo
                          </h6>
                          <div className="space-y-2">
                            {faenas.map((f) => (
                              <button
                                key={"ctr_fa_" + f.id}
                                onClick={() => toggleFaena(f.id)}
                                className={`w-full text-[11px] font-bold px-3 py-2 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                                  f.cumplio
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950 hover:bg-emerald-100/30'
                                    : 'bg-rose-50 border-rose-200 text-rose-955 hover:bg-rose-100/30'
                                }`}
                              >
                                <span className="truncate max-w-[200px]">{f.actividad}</span>
                                <span className="font-black shrink-0 ml-2">
                                  {f.cumplio ? '✓ TRABAJÓ' : '❌ FALTÓ ($150)'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>

                </div>

                {/* EL COMPONENTE COMPLETO DE INGRESOS Y GASTOS (CON CRUD ACTIVADO COMO ADMIN) */}
                <div id="modulo-finanzas" className="scroll-mt-24">
                  <FinancePanel isAdmin={true} />
                </div>
              </div>
            )}
          </div>
        )}
      </main>
        </>
      )}

      {/* PIE DE PÁGINA SIMPLE SIN DETALLES TÉCNICOS */}
      <footer className="mt-16 bg-slate-900 text-slate-400 py-10 px-6 text-center mt-auto border-t-4 border-indigo-600">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 text-sm font-bold">
          <p className="leading-tight text-slate-300">
            © 2026 Mesa Directiva Ejidal de San Isidro, Coahuila • Prototipo de Transparencia y Accesibilidad Campesina.
          </p>
          <div className="flex gap-4">
            <span className="text-emerald-400 font-extrabold">Verde: Libre</span>
            <span className="text-amber-400 font-extrabold">Amarillo: Aviso</span>
            <span className="text-rose-400 font-extrabold">Rojo: Retenido</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

