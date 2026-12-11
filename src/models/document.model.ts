import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/db.config';

export type DocumentStatus = 'PROCESSING' | 'READY' | 'FAILED';

export interface DocumentAttributes {
  id: string;
  userId: number;
  docKey: string;
  fileName: string;
  storagePath: string;
  fileSizeBytes: number;
  pageCount: number;
  version: number;
  isActive: boolean;
  status: DocumentStatus;
  chunkCount: number;
  errorMessage?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DocumentCreationAttributes
  extends Optional<
    DocumentAttributes,
    | 'id'
    | 'pageCount'
    | 'version'
    | 'isActive'
    | 'status'
    | 'chunkCount'
    | 'errorMessage'
    | 'createdAt'
    | 'updatedAt'
  > {}

export class Document
  extends Model<DocumentAttributes, DocumentCreationAttributes>
  implements DocumentAttributes
{
  declare id: string;
  declare userId: number;
  declare docKey: string;
  declare fileName: string;
  declare storagePath: string;
  declare fileSizeBytes: number;
  declare pageCount: number;
  declare version: number;
  declare isActive: boolean;
  declare status: DocumentStatus;
  declare chunkCount: number;
  declare errorMessage?: string | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Document.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    docKey: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    fileName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    storagePath: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    fileSizeBytes: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    pageCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    version: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    status: {
      type: DataTypes.ENUM('PROCESSING', 'READY', 'FAILED'),
      allowNull: false,
      defaultValue: 'PROCESSING',
    },
    chunkCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'documents',
    timestamps: true,
    indexes: [
      { fields: ['userId', 'isActive'] },
      { fields: ['userId', 'docKey', 'version'] },
    ],
  }
);
