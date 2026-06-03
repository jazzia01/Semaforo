export interface Faena {
  id: string;
  actividad: string;
  fecha: string;
  cumplio: boolean;
  multa: number;
}

export interface Asamblea {
  id: string;
  tipo: string;
  fecha: string;
  asistio: boolean;
  multa: number;
}

export interface Apoyo {
  id: string;
  nombre: string;
  descripcion: string;
  estado: 'listo' | 'retenido' | 'suspendido';
  instrucciones: string;
}

export interface Ejidatario {
  id: string;
  nombre: string;
  genero: 'M' | 'F';
  ejido: string;
  faenas: Faena[];
  asambleas: Asamblea[];
  apoyos: Apoyo[];
  debeAgua?: number;
  debeFiesta?: number;
  email?: string;
}

export interface Adjunto {
  id: string;
  nombre: string;
  tipo: 'imagen' | 'pdf';
  url: string; // Base64 or object URL or generated preview representation
  size: string;
}

export interface RegistroFinanciero {
  id: string;
  tipo: 'ingreso' | 'gasto';
  concepto: string;
  monto: number;
  fecha: string;
  categoria: string;
  descripcion: string;
  adjuntos: Adjunto[];
}

export const REGISTROS_FINANCIEROS_SEEDS: RegistroFinanciero[] = [
  {
    id: "rf1",
    tipo: "ingreso",
    concepto: "Cuotas colectadas para bomba de riego",
    monto: 5400,
    fecha: "2026-05-18",
    categoria: "Servicio de Riego",
    descripcion: "Aportaciones de 18 ejidatarios de la fracción norte para mantenimiento preventivo de la cuchilla eléctrica.",
    adjuntos: [
      { id: "adj1", nombre: "recibo_colectivo_bomba_firmas.pdf", tipo: "pdf", url: "#", size: "340 KB" },
      { id: "adj2", nombre: "captura_deposito_bomba.jpg", tipo: "imagen", url: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&q=80&w=400", size: "1.2 MB" }
    ]
  },
  {
    id: "rf2",
    tipo: "gasto",
    concepto: "Refacciones y empaques para válvula pozo 3",
    monto: 1650,
    fecha: "2026-05-14",
    categoria: "Obras Comunales",
    descripcion: "Factura de Ferretería El Centenario por mangueras reforzadas y sellos hidráulicos para frenar filtración.",
    adjuntos: [
      { id: "adj3", nombre: "factura_f6772_refacciones.pdf", tipo: "pdf", url: "#", size: "185 KB" }
    ]
  },
  {
    id: "rf3",
    tipo: "ingreso",
    concepto: "Multas recaudadas de asamblea extraordinaria",
    monto: 1200,
    fecha: "2026-05-11",
    categoria: "Multas y Sanciones",
    descripcion: "Cobros directos en ventanilla por inasistencias acumuladas injustificadas solventadas por ejidatarios rezagados.",
    adjuntos: [
      { id: "adj4", nombre: "registro_caja_multas.jpg", tipo: "imagen", url: "https://images.unsplash.com/photo-1563013544-824ae1d704d3?auto=format&fit=crop&q=80&w=400", size: "750 KB" }
    ]
  },
  {
    id: "rf4",
    tipo: "gasto",
    concepto: "Diesel para Tractor Ejidal Jhon Deere",
    monto: 2450,
    fecha: "2026-05-08",
    categoria: "Combustible y Transporte",
    descripcion: "Compra de combustible de diésel para trabajos del rastreo de parcelas comunales y nivelación del camino al mezquital.",
    adjuntos: [
      { id: "adj5", nombre: "ticket_gasol_revolucion.jpg", tipo: "imagen", url: "https://images.unsplash.com/photo-1527018601619-a508a2be00cd?auto=format&fit=crop&q=80&w=400", size: "480 KB" }
    ]
  }
];

export const EJIDATARIOS_SEEDS: Ejidatario[] = [
  {
    id: "pedro",
    nombre: "Pedro Pérez",
    genero: "M",
    ejido: "Ejido San Isidro, Coahuila",
    faenas: [
      { id: "f1", actividad: "Limpieza del canal de riego principal", fecha: "10 de Mayo, 2026", cumplio: true, multa: 0 },
      { id: "f2", actividad: "Deshierbe del camino real al panteón", fecha: "25 de Abril, 2026", cumplio: true, multa: 0 },
      { id: "f3", actividad: "Mantenimiento a la plaza de la iglesia", fecha: "12 de Abril, 2026", cumplio: true, multa: 0 }
    ],
    asambleas: [
      { id: "a1", tipo: "Asamblea de Reparto Ejidal de Aguas", fecha: "15 de Mayo, 2026", asistio: true, multa: 0 },
      { id: "a2", tipo: "Asamblea General de Presupuesto", fecha: "1 de Mayo, 2026", asistio: true, multa: 0 }
    ],
    apoyos: [
      { id: "ap1", nombre: "Bono Semestral de Bienestar / Procampo", descripcion: "Ayuda financiera para siembra de temporal.", estado: "listo", instrucciones: "Pasa directamente por tu fajo monetario con la Tesorera María en la oficina principal." },
      { id: "ap2", nombre: "Semillas de Maíz Híbrido Gratuitas", descripcion: "Saco de 50 kg de grano premium para siembra.", estado: "listo", instrucciones: "Recoge tu saco en la bodega ejidal presenting the talón verde." }
    ],
    debeAgua: 0,
    debeFiesta: 0
  },
  {
    id: "maria",
    nombre: "María Gómez",
    genero: "F",
    ejido: "Ejido San Isidro, Coahuila",
    faenas: [
      { id: "f1", actividad: "Limpieza del canal de riego principal", fecha: "10 de Mayo, 2026", cumplio: false, multa: 150 },
      { id: "f2", actividad: "Deshierbe del camino real al panteón", fecha: "25 de Abril, 2026", cumplio: true, multa: 0 },
      { id: "f3", actividad: "Mantenimiento a la plaza de la iglesia", fecha: "12 de Abril, 2026", cumplio: true, multa: 0 }
    ],
    asambleas: [
      { id: "a1", tipo: "Asamblea de Reparto Ejidal de Aguas", fecha: "15 de Mayo, 2026", asistio: true, multa: 0 },
      { id: "a2", tipo: "Asamblea General de Presupuesto", fecha: "1 de Mayo, 2026", asistio: true, multa: 0 }
    ],
    apoyos: [
      { id: "ap1", nombre: "Bono Semestral de Bienestar / Procampo", descripcion: "Ayuda financiera para siembra de temporal.", estado: "retenido", instrucciones: "Temporalmente en pausa. Tu apoyo se liberará automáticamente al regularizar la faena faltante ($150) o cumplir la faena de compensación de este Domingo." },
      { id: "ap2", nombre: "Semillas de Maíz Híbrido Gratuitas", descripcion: "Saco de 50 kg de grano premium para siembra.", estado: "listo", instrucciones: "Recoge tu saco en la bodega ejidal presentando el talón amarillo." }
    ],
    debeAgua: 50,
    debeFiesta: 120
  },
  {
    id: "cleto",
    nombre: "Cleto Ortiz",
    genero: "M",
    ejido: "Ejido San Isidro, Coahuila",
    faenas: [
      { id: "f1", actividad: "Limpieza del canal de riego principal", fecha: "10 de Mayo, 2026", cumplio: false, multa: 150 },
      { id: "f2", actividad: "Deshierbe del camino real al panteón", fecha: "25 de Abril, 2026", cumplio: false, multa: 150 },
      { id: "f3", actividad: "Mantenimiento a la plaza de la iglesia", fecha: "12 de Abril, 2026", cumplio: true, multa: 0 }
    ],
    asambleas: [
      { id: "a1", tipo: "Asamblea de Reparto Ejidal de Aguas", fecha: "15 de Mayo, 2026", asistio: false, multa: 200 },
      { id: "a2", tipo: "Asamblea General de Presupuesto", fecha: "1 de Mayo, 2026", asistio: false, multa: 200 }
    ],
    apoyos: [
      { id: "ap1", nombre: "Bono Semestral de Bienestar / Procampo", descripcion: "Ayuda financiera para siembra de temporal.", estado: "suspendido", instrucciones: "PAGOS BLOQUEADOS. Tienes $700 acumulados en multas ejidales pendientes. Acude urgente con la Mesa Directiva para acordar un plan de pago o faenas extraordinarias de compensación." },
      { id: "ap2", nombre: "Semillas de Maíz Híbrido Gratuitas", descripcion: "Saco de 50 kg de grano premium para siembra.", estado: "suspendido", instrucciones: "Saco retenido por morosidad grave. Favor de regularizar su situación de multas para poder retirar insumos ejidales." }
    ],
    debeAgua: 250,
    debeFiesta: 120
  }
];

export function calcularEstadoSemaforo(faenas: Faena[], asambleas: Asamblea[]) {
  const faltasFaenas = faenas.filter(f => !f.cumplio).length;
  const faltasAsambleas = asambleas.filter(a => !a.asistio).length;
  const totalMultas = faenas.reduce((sum, f) => sum + (f.cumplio ? 0 : f.multa), 0) + 
                       asambleas.reduce((sum, a) => sum + (a.asistio ? 0 : a.multa), 0);

  let color: 'verde' | 'amarillo' | 'rojo' = 'verde';
  let mensaje = "";
  let recomendacion = "";

  if (faltasFaenas >= 2 || faltasAsambleas >= 2 || totalMultas >= 300) {
    color = 'rojo';
    mensaje = "¡ATENCIÓN! Estás Suspendido Temporalmente";
    recomendacion = "Tienes deudas o faltas acumuladas importantes. Por favor acude al Comisariado Ejidal o con el Tesorero para regularizar tus pagos o pactar nuevas faenas de compensación.";
  } else if (faltasFaenas === 1 || faltasAsambleas === 1) {
    color = 'amarillo';
    mensaje = "¡ALERTA! Tienes un aviso o falta pendiente";
    recomendacion = "Estás a tiempo de evitar multas mayores. Cumple con la faena de compensación asignada o haz tu aportación correspondiente de forma oportuna para evitar perder tus apoyos.";
  } else {
    color = 'verde';
    mensaje = "¡AL CORRIENTE! Estás al día con tus obligaciones";
    recomendacion = "Sin faltas ni multas registradas en los últimos periodos. ¡Muchas gracias por tu valiosa participación en el desarrollo de la comunidad rural!";
  }

  return { color, mensaje, recomendacion, totalMultas, faltasFaenas, faltasAsambleas };
}
