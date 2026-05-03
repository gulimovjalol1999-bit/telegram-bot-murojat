import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type BotDocument = Bot & Document;

@Schema({ timestamps: true })
export class Bot {
  @Prop()
  chatId!: number;

  @Prop()
  name!: string;

  @Prop()
  phone?: string;

  @Prop({
    type: {
      latitude: Number,
      longitude: Number,
    },
  })
  location?: {
    latitude: number;
    longitude: number;
  };
}

export const BotSchema = SchemaFactory.createForClass(Bot);







