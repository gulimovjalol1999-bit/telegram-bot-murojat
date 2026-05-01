import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Bot, BotDocument } from "./entities/bot.entity";
import { Model } from "mongoose";
import TelegramBot from "node-telegram-bot-api";

@Injectable()
export class BotService {
  private sessions = new Map<
    number,
    {
      answer: number;
      count: number;
      correct: number;
      active: boolean;
    }
  >();

  private generateQuestion() {
    const a = Math.floor(Math.random() * 10);
    const b = Math.floor(Math.random() * 10);

    return {
      question: `${a} + ${b} = ?`,
      answer: a + b,
    };
  }

  private bot: TelegramBot;

  private teacherId: number = Number(process.env.TEACHER_ID as string);
  constructor(@InjectModel(Bot.name) private botModel: Model<BotDocument>) {
    this.bot = new TelegramBot(process.env.BOT_TOKEN as string, {
      polling: true,
      // webHook: true
    });

    this.bot.setMyCommands([
      { command: "/start", description: "royxatdan otish" },
      { command: "/amallar", description: "bot amallari" },
      { command: "/test", description: "Matematik amallar" },
    ]);

    // test
    this.bot.onText(/\/test/, (msg) => {
      const chatId: number = msg.chat.id;

      const { question, answer } = this.generateQuestion();

      this.sessions.set(chatId, {
        answer,
        count: 1,
        correct: 0,
        active: true,
      });

      this.bot.sendMessage(chatId, `1/10\n${question}`);
    });

    // start
    this.bot.onText(/\/start/, async (msg) => {
      const chatId: number = msg.chat.id;

      const foundedStudent = await this.botModel.findOne({ chatId });

      if (!foundedStudent) {
        await this.botModel.create({ chatId, name: msg.from?.first_name });
        this.bot.sendMessage(chatId, "Siz botdan ro'yxatdan o'tdingiz");
        return;
      } else {
        this.bot.sendMessage(chatId, "Siz botdan foydalanishingiz mumkin");
        return;
      }
    });

    // amallar
    this.bot.onText(/\/amallar/, (msg) => {
      const chatId: number = msg.chat.id;

      this.bot.sendMessage(chatId, "Amallar", {
        reply_markup: {
          keyboard: [
            [
              { text: "contact", request_contact: true },
              { text: "location", request_location: true },
            ],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      });
    });

    // message
    this.bot.on("message", (msg) => {
      const chatId: number = msg.chat.id;
      const name: string = msg.from?.first_name as string;

      const session = this.sessions.get(chatId);

      if (session?.active && msg.text && !isNaN(Number(msg.text))) {
        const userAnswer = Number(msg.text);

        if (userAnswer === session.answer) {
          session.correct++;
        }

        if (session.count === 10) {
          this.bot.sendMessage(
            chatId,
            `✅ Test tugadi!\nNatija: ${session.correct}/10`,
          );
          session.active = false;
          return;
        }

        const { question, answer } = this.generateQuestion();

        session.answer = answer;
        session.count++;

        this.bot.sendMessage(chatId, `${session.count}/10\n${question}`);
        return;
      }

      if (msg.video_note) {
        this.bot.sendMessage(this.teacherId, name);
        this.bot.sendVideoNote(this.teacherId, msg.video_note.file_id);
      }

      if (msg.voice && msg.reply_to_message) {
        const studentId: number = Number(
          msg.reply_to_message.text?.split(" ")[1],
        );
        this.bot.sendVoice(studentId, msg.voice.file_id);
      } else if (msg.voice) {
        this.bot.sendVoice(this.teacherId, msg.voice.file_id);
      }

      if (msg.audio) {
        this.bot.sendAudio(this.teacherId, msg.audio.file_id);
      }

      if (msg.location) {
        this.bot.sendMessage(this.teacherId, name);
        this.bot.sendLocation(
          this.teacherId,
          msg.location.latitude,
          msg.location.longitude,
        );
        return;
      }

      if (msg.contact) {
        this.bot.sendMessage(this.teacherId, name);
        this.bot.sendContact(this.teacherId, msg.contact.phone_number, name);
        return;
      }

      // student
      if (
        chatId !== this.teacherId &&
        msg.text &&
        !["/start", "/amallar"].includes(msg.text)
      ) {
        this.bot.sendMessage(
          this.teacherId,
          `chatId: ${chatId} ismi: ${name} ${msg.text}`,
        );
        return;
      }

      if (
        chatId === this.teacherId &&
        msg.text &&
        msg.reply_to_message &&
        msg.text !== "/start" &&
        msg.text !== "/amallar"
      ) {
        const studentId: number = Number(
          msg.reply_to_message.text?.split(" ")[1],
        );
        this.bot.sendMessage(studentId, `${msg.text}`);
      }
    });
  }
}
