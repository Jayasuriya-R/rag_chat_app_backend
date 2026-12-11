import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/db.config';

export interface CitationItem {
  sourceNumber: number;
  documentId: string;
  fileName: string;
  version: number;
  page: number;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

export interface ChatMessageAttributes {
  id: string;
  userId: number;
  documentId?: string | null;
  role: 'user' | 'assistant';
  content: string;
  citations?: CitationItem[] | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ChatMessageCreationAttributes
  extends Optional<
    ChatMessageAttributes,
    'id' | 'documentId' | 'citations' | 'createdAt' | 'updatedAt'
  > {}

export class ChatMessage
  extends Model<ChatMessageAttributes, ChatMessageCreationAttributes>
  implements ChatMessageAttributes
{
  declare id: string;
  declare userId: number;
  declare documentId?: string | null;
  declare role: 'user' | 'assistant';
  declare content: string;
  declare citations?: CitationItem[] | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

ChatMessage.init(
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
    documentId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    role: {
      type: DataTypes.ENUM('user', 'assistant'),
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT('long'),
      allowNull: false,
    },
    citations: {
      type: DataTypes.JSON,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'chat_messages',
    timestamps: true,
    indexes: [{ fields: ['userId', 'createdAt'] }],
  }
);
