// Generated from the remote Supabase schema on 2026-11-27.
// Refresh with: supabase gen types typescript --remote=cbkcfrcwjhgruepzmrel --schema public
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ampliaciones_plazo: {
        Row: {
          creado_en: string
          creado_por: string
          dias: number
          estado: string
          fecha: string
          id: string
          motivo: string
          obra_id: string
        }
        Insert: {
          creado_en?: string
          creado_por: string
          dias: number
          estado?: string
          fecha?: string
          id?: string
          motivo: string
          obra_id: string
        }
        Update: {
          creado_en?: string
          creado_por?: string
          dias?: number
          estado?: string
          fecha?: string
          id?: string
          motivo?: string
          obra_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ampliaciones_plazo_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ampliaciones_plazo_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      auditoria: {
        Row: {
          accion: string
          actor_id: string | null
          antes: Json | null
          despues: Json | null
          id: number
          modulo: string
          obra_id: string | null
          ocurrido_en: string
          registro_id: string
          tabla: string
        }
        Insert: {
          accion: string
          actor_id?: string | null
          antes?: Json | null
          despues?: Json | null
          id?: never
          modulo: string
          obra_id?: string | null
          ocurrido_en?: string
          registro_id: string
          tabla: string
        }
        Update: {
          accion?: string
          actor_id?: string | null
          antes?: Json | null
          despues?: Json | null
          id?: never
          modulo?: string
          obra_id?: string | null
          ocurrido_en?: string
          registro_id?: string
          tabla?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auditoria_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      avance_programado: {
        Row: {
          actualizado_en: string
          actualizado_por: string
          monto: number
          obra_id: string
          periodo: string
        }
        Insert: {
          actualizado_en?: string
          actualizado_por: string
          monto: number
          obra_id: string
          periodo: string
        }
        Update: {
          actualizado_en?: string
          actualizado_por?: string
          monto?: number
          obra_id?: string
          periodo?: string
        }
        Relationships: [
          {
            foreignKeyName: "avance_programado_actualizado_por_fkey"
            columns: ["actualizado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avance_programado_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      calendario_avance_base: {
        Row: {
          monto: number
          obra_id: string
          periodo: string
          version_id: string
        }
        Insert: {
          monto: number
          obra_id: string
          periodo: string
          version_id: string
        }
        Update: {
          monto?: number
          obra_id?: string
          periodo?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendario_avance_base_obra_id_version_id_fkey"
            columns: ["obra_id", "version_id"]
            isOneToOne: false
            referencedRelation: "calendario_lineas_base"
            referencedColumns: ["obra_id", "version_id"]
          },
        ]
      }
      calendario_items: {
        Row: {
          codigo: string
          creado_en: string
          descripcion: string
          id: string
          metrado: number | null
          obra_id: string
          orden: number
          precio_unitario: number | null
          tipo: string
          unidad: string | null
          version_id: string
        }
        Insert: {
          codigo: string
          creado_en?: string
          descripcion: string
          id?: string
          metrado?: number | null
          obra_id: string
          orden?: number
          precio_unitario?: number | null
          tipo: string
          unidad?: string | null
          version_id: string
        }
        Update: {
          codigo?: string
          creado_en?: string
          descripcion?: string
          id?: string
          metrado?: number | null
          obra_id?: string
          orden?: number
          precio_unitario?: number | null
          tipo?: string
          unidad?: string | null
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendario_items_obra_id_version_id_fkey"
            columns: ["obra_id", "version_id"]
            isOneToOne: false
            referencedRelation: "calendario_versiones"
            referencedColumns: ["obra_id", "id"]
          },
        ]
      }
      calendario_lineas_base: {
        Row: {
          aprobado_en: string
          aprobado_por: string
          obra_id: string
          plazo_vigente_dias: number
          version_id: string
        }
        Insert: {
          aprobado_en?: string
          aprobado_por: string
          obra_id: string
          plazo_vigente_dias: number
          version_id: string
        }
        Update: {
          aprobado_en?: string
          aprobado_por?: string
          obra_id?: string
          plazo_vigente_dias?: number
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendario_lineas_base_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendario_lineas_base_obra_id_version_id_fkey"
            columns: ["obra_id", "version_id"]
            isOneToOne: true
            referencedRelation: "calendario_versiones"
            referencedColumns: ["obra_id", "id"]
          },
        ]
      }
      calendario_meses: {
        Row: {
          item_id: string
          monto: number
          obra_id: string
          periodo: string
          version_id: string
        }
        Insert: {
          item_id: string
          monto: number
          obra_id: string
          periodo: string
          version_id: string
        }
        Update: {
          item_id?: string
          monto?: number
          obra_id?: string
          periodo?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendario_meses_obra_id_version_id_fkey"
            columns: ["obra_id", "version_id"]
            isOneToOne: false
            referencedRelation: "calendario_versiones"
            referencedColumns: ["obra_id", "id"]
          },
          {
            foreignKeyName: "calendario_meses_obra_id_version_id_item_id_fkey"
            columns: ["obra_id", "version_id", "item_id"]
            isOneToOne: false
            referencedRelation: "calendario_items"
            referencedColumns: ["obra_id", "version_id", "id"]
          },
        ]
      }
      calendario_versiones: {
        Row: {
          aprobado_en: string | null
          aprobado_por: string | null
          comentario: string
          creado_en: string
          creado_por: string
          estado: string
          id: string
          numero: number
          obra_id: string
          presentado_en: string | null
        }
        Insert: {
          aprobado_en?: string | null
          aprobado_por?: string | null
          comentario?: string
          creado_en?: string
          creado_por: string
          estado: string
          id?: string
          numero: number
          obra_id: string
          presentado_en?: string | null
        }
        Update: {
          aprobado_en?: string | null
          aprobado_por?: string | null
          comentario?: string
          creado_en?: string
          creado_por?: string
          estado?: string
          id?: string
          numero?: number
          obra_id?: string
          presentado_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendario_versiones_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendario_versiones_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendario_versiones_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      carta_archivos: {
        Row: {
          bytes: number
          carta_id: string
          id: string
          mime_type: string
          nombre_archivo: string
          obra_id: string
          ruta_storage: string
          subido_en: string
          subido_por: string
        }
        Insert: {
          bytes: number
          carta_id: string
          id?: string
          mime_type: string
          nombre_archivo: string
          obra_id: string
          ruta_storage: string
          subido_en?: string
          subido_por: string
        }
        Update: {
          bytes?: number
          carta_id?: string
          id?: string
          mime_type?: string
          nombre_archivo?: string
          obra_id?: string
          ruta_storage?: string
          subido_en?: string
          subido_por?: string
        }
        Relationships: [
          {
            foreignKeyName: "carta_archivos_obra_id_carta_id_fkey"
            columns: ["obra_id", "carta_id"]
            isOneToOne: false
            referencedRelation: "cartas_fianza"
            referencedColumns: ["obra_id", "id"]
          },
          {
            foreignKeyName: "carta_archivos_subido_por_fkey"
            columns: ["subido_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cartas_fianza: {
        Row: {
          banco: string
          creada_en: string
          creada_por: string
          fecha_emision: string
          fecha_vencimiento: string
          id: string
          monto: number
          numero: string
          obra_id: string
          sustituida_por: string | null
          tipo: string
        }
        Insert: {
          banco: string
          creada_en?: string
          creada_por: string
          fecha_emision: string
          fecha_vencimiento: string
          id?: string
          monto: number
          numero: string
          obra_id: string
          sustituida_por?: string | null
          tipo: string
        }
        Update: {
          banco?: string
          creada_en?: string
          creada_por?: string
          fecha_emision?: string
          fecha_vencimiento?: string
          id?: string
          monto?: number
          numero?: string
          obra_id?: string
          sustituida_por?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "cartas_fianza_creada_por_fkey"
            columns: ["creada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cartas_fianza_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cartas_fianza_sustituida_por_fkey"
            columns: ["sustituida_por"]
            isOneToOne: false
            referencedRelation: "cartas_fianza"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_usuarios: {
        Row: {
          asignado_en: string
          asignado_por: string
          obra_id: string
          rol: string
          usuario_id: string
        }
        Insert: {
          asignado_en?: string
          asignado_por: string
          obra_id: string
          rol: string
          usuario_id: string
        }
        Update: {
          asignado_en?: string
          asignado_por?: string
          obra_id?: string
          rol?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_usuarios_asignado_por_fkey"
            columns: ["asignado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_usuarios_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_usuarios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      obras: {
        Row: {
          actualizado_en: string
          adelanto_pct: number
          contratista: string
          contrato: string
          creada_por: string
          creado_en: string
          entidad: string
          estado: string
          fecha_inicio: string
          id: string
          monto: number
          nombre: string
          plazo_dias: number
          ruc_entidad: string
          sistema: string
        }
        Insert: {
          actualizado_en?: string
          adelanto_pct?: number
          contratista: string
          contrato: string
          creada_por: string
          creado_en?: string
          entidad: string
          estado: string
          fecha_inicio: string
          id?: string
          monto: number
          nombre: string
          plazo_dias: number
          ruc_entidad?: string
          sistema: string
        }
        Update: {
          actualizado_en?: string
          adelanto_pct?: number
          contratista?: string
          contrato?: string
          creada_por?: string
          creado_en?: string
          entidad?: string
          estado?: string
          fecha_inicio?: string
          id?: string
          monto?: number
          nombre?: string
          plazo_dias?: number
          ruc_entidad?: string
          sistema?: string
        }
        Relationships: [
          {
            foreignKeyName: "obras_creada_por_fkey"
            columns: ["creada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_personal: {
        Row: {
          fecha_pago: string
          id: string
          monto: number
          obra_id: string
          observacion: string
          planilla_detalle_id: string
          planilla_id: string
          registrado_en: string
          registrado_por: string
        }
        Insert: {
          fecha_pago: string
          id?: string
          monto: number
          obra_id: string
          observacion?: string
          planilla_detalle_id: string
          planilla_id: string
          registrado_en?: string
          registrado_por: string
        }
        Update: {
          fecha_pago?: string
          id?: string
          monto?: number
          obra_id?: string
          observacion?: string
          planilla_detalle_id?: string
          planilla_id?: string
          registrado_en?: string
          registrado_por?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagos_personal_obra_id_planilla_id_fkey"
            columns: ["obra_id", "planilla_id"]
            isOneToOne: false
            referencedRelation: "planillas"
            referencedColumns: ["obra_id", "id"]
          },
          {
            foreignKeyName: "pagos_personal_planilla_id_planilla_detalle_id_fkey"
            columns: ["planilla_id", "planilla_detalle_id"]
            isOneToOne: false
            referencedRelation: "planilla_detalles"
            referencedColumns: ["planilla_id", "id"]
          },
          {
            foreignKeyName: "pagos_personal_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          activo: boolean
          actualizado_en: string
          correo: string
          creado_en: string
          es_administrador: boolean
          id: string
          nombre: string
          usuario: string
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          correo: string
          creado_en?: string
          es_administrador?: boolean
          id: string
          nombre: string
          usuario: string
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          correo?: string
          creado_en?: string
          es_administrador?: boolean
          id?: string
          nombre?: string
          usuario?: string
        }
        Relationships: []
      }
      permisos_rol: {
        Row: {
          actualizado_en: string
          actualizado_por: string | null
          modulo: string
          nivel: string
          rol: string
        }
        Insert: {
          actualizado_en?: string
          actualizado_por?: string | null
          modulo: string
          nivel: string
          rol: string
        }
        Update: {
          actualizado_en?: string
          actualizado_por?: string | null
          modulo?: string
          nivel?: string
          rol?: string
        }
        Relationships: [
          {
            foreignKeyName: "permisos_rol_actualizado_por_fkey"
            columns: ["actualizado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      planilla_detalles: {
        Row: {
          creado_en: string
          id: string
          monto_planilla: number
          obra_id: string
          observacion: string
          planilla_id: string
          trabajador_id: string
        }
        Insert: {
          creado_en?: string
          id?: string
          monto_planilla: number
          obra_id: string
          observacion?: string
          planilla_id: string
          trabajador_id: string
        }
        Update: {
          creado_en?: string
          id?: string
          monto_planilla?: number
          obra_id?: string
          observacion?: string
          planilla_id?: string
          trabajador_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planilla_detalle_trabajador_fk"
            columns: ["obra_id", "trabajador_id"]
            isOneToOne: false
            referencedRelation: "trabajadores"
            referencedColumns: ["obra_id", "id"]
          },
          {
            foreignKeyName: "planilla_detalles_obra_id_planilla_id_fkey"
            columns: ["obra_id", "planilla_id"]
            isOneToOne: false
            referencedRelation: "planillas"
            referencedColumns: ["obra_id", "id"]
          },
        ]
      }
      planillas: {
        Row: {
          cerrada_en: string | null
          cerrada_por: string | null
          creada_en: string
          creada_por: string
          estado: string
          id: string
          obra_id: string
          observacion: string
          periodo: string
        }
        Insert: {
          cerrada_en?: string | null
          cerrada_por?: string | null
          creada_en?: string
          creada_por: string
          estado?: string
          id?: string
          obra_id: string
          observacion?: string
          periodo: string
        }
        Update: {
          cerrada_en?: string | null
          cerrada_por?: string | null
          creada_en?: string
          creada_por?: string
          estado?: string
          id?: string
          obra_id?: string
          observacion?: string
          periodo?: string
        }
        Relationships: [
          {
            foreignKeyName: "planillas_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planillas_creada_por_fkey"
            columns: ["creada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planillas_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      trabajadores: {
        Row: {
          cargo: string
          categoria: string
          creado_en: string
          creado_por: string
          dni: string
          fecha_cese: string | null
          fecha_ingreso: string
          id: string
          motivo_cese: string | null
          nombre: string
          obra_id: string
          pago_mensual_referencial: number
          tipo_contrato: string
        }
        Insert: {
          cargo: string
          categoria: string
          creado_en?: string
          creado_por: string
          dni: string
          fecha_cese?: string | null
          fecha_ingreso: string
          id?: string
          motivo_cese?: string | null
          nombre: string
          obra_id: string
          pago_mensual_referencial: number
          tipo_contrato: string
        }
        Update: {
          cargo?: string
          categoria?: string
          creado_en?: string
          creado_por?: string
          dni?: string
          fecha_cese?: string | null
          fecha_ingreso?: string
          id?: string
          motivo_cese?: string | null
          nombre?: string
          obra_id?: string
          pago_mensual_referencial?: number
          tipo_contrato?: string
        }
        Relationships: [
          {
            foreignKeyName: "trabajadores_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trabajadores_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      valorizacion_versiones: {
        Row: {
          adelanto_directo: number
          adelanto_materiales: number
          aprobada_en: string | null
          aprobada_por: string | null
          comentario_revision: string
          deduccion: number
          estado: string
          fondo_garantia: number
          id: string
          obra_id: string
          pagada_en: string | null
          penalidades: number
          reajuste: number
          registrada_en: string
          registrada_por: string
          valorizacion_id: string
          vb: number
          version: number
        }
        Insert: {
          adelanto_directo?: number
          adelanto_materiales?: number
          aprobada_en?: string | null
          aprobada_por?: string | null
          comentario_revision?: string
          deduccion?: number
          estado: string
          fondo_garantia?: number
          id?: string
          obra_id: string
          pagada_en?: string | null
          penalidades?: number
          reajuste?: number
          registrada_en?: string
          registrada_por: string
          valorizacion_id: string
          vb: number
          version: number
        }
        Update: {
          adelanto_directo?: number
          adelanto_materiales?: number
          aprobada_en?: string | null
          aprobada_por?: string | null
          comentario_revision?: string
          deduccion?: number
          estado?: string
          fondo_garantia?: number
          id?: string
          obra_id?: string
          pagada_en?: string | null
          penalidades?: number
          reajuste?: number
          registrada_en?: string
          registrada_por?: string
          valorizacion_id?: string
          vb?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "valorizacion_versiones_aprobada_por_fkey"
            columns: ["aprobada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "valorizacion_versiones_obra_id_valorizacion_id_fkey"
            columns: ["obra_id", "valorizacion_id"]
            isOneToOne: false
            referencedRelation: "valorizaciones"
            referencedColumns: ["obra_id", "id"]
          },
          {
            foreignKeyName: "valorizacion_versiones_registrada_por_fkey"
            columns: ["registrada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      valorizaciones: {
        Row: {
          creada_en: string
          creada_por: string
          dias: number
          id: string
          obra_id: string
          periodo: string
          version_actual: number
          version_oficial: number | null
        }
        Insert: {
          creada_en?: string
          creada_por: string
          dias: number
          id?: string
          obra_id: string
          periodo: string
          version_actual?: number
          version_oficial?: number | null
        }
        Update: {
          creada_en?: string
          creada_por?: string
          dias?: number
          id?: string
          obra_id?: string
          periodo?: string
          version_actual?: number
          version_oficial?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "valorizaciones_creada_por_fkey"
            columns: ["creada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "valorizaciones_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      contactos_obra: {
        Row: {
          nombre: string | null
          obra_id: string | null
          rol: string | null
          usuario_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_usuarios_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_usuarios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }

    Functions: {
      es_administrador: { Args: never; Returns: boolean }
      puede_en_obra: {
        Args: { p_accion?: string; p_modulo: string; p_obra: string }
        Returns: boolean
      }
      crear_valorizacion_con_version: {
        Args: {
          p_obra_id: string
          p_periodo: string
          p_dias: number
          p_version: number
          p_vb: number
          p_reajuste: number
          p_deduccion: number
          p_adelanto_directo: number
          p_adelanto_materiales: number
          p_fondo_garantia: number
          p_penalidades: number
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }

  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
