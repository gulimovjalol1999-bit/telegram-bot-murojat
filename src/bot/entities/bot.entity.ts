import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import {Document} from "mongoose"

export type BotDocument = Bot & Document

@Schema({timestamps: true})
export class Bot {
  @Prop()
  chatId!: number; 

  @Prop()
  name!: string;
}

export const BotSchema = SchemaFactory.createForClass(Bot)
